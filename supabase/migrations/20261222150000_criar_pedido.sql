-- Etapa 4 · Criação de pedido no servidor, reserva de estoque e expiração.
--
-- O site nunca grava pedido direto: chama a Edge Function create-order, que chama
-- public.create_order() com a chave do servidor. Esta função:
--   • recalcula preço de cada item e o frete pelo banco (ignora valores do navegador);
--   • trava as linhas dos produtos (FOR UPDATE) e desconta o estoque na mesma transação,
--     então dois clientes não compram a mesma última unidade;
--   • aceita uma chave de idempotência: o mesmo pedido enviado duas vezes vira um só;
--   • cria o pedido como "aguardando", com prazo para pagar (settings.order_expiry_hours).
-- Pedido cancelado (ou expirado) devolve o estoque reservado.

-- ── Erros com código para o site mostrar a mensagem certa ────────────
-- Todos usam o SQLSTATE P0001 e o motivo em MESSAGE; detalhes (JSON) em DETAIL.

create function private.order_error(p_reason text, p_detail jsonb default null)
returns void
language plpgsql
set search_path = ''
as $$
begin
  raise exception using errcode = 'P0001', message = p_reason, detail = coalesce(p_detail::text, '');
end;
$$;

revoke all on function private.order_error(text, jsonb) from public, anon, authenticated;

-- ── Criar pedido ──────────────────────────────────────────────────────

create function public.create_order(p_customer_id uuid, p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key       text := nullif(btrim(p_payload ->> 'idempotency_key'), '');
  v_existing  public.orders;
  v_order     public.orders;
  v_settings  public.settings;
  v_ship      public.shipping_options;
  v_cust      jsonb := coalesce(p_payload -> 'customer', '{}'::jsonb);
  v_addr      jsonb := coalesce(p_payload -> 'address', '{}'::jsonb);
  v_name      text := btrim(coalesce(v_cust ->> 'name', ''));
  v_email     text := lower(btrim(coalesce(v_cust ->> 'email', '')));
  v_phone     text := regexp_replace(coalesce(v_cust ->> 'phone', ''), '\D', '', 'g');
  v_birth     date;
  v_payment   public.payment_method;
  v_items     jsonb;
  v_missing   jsonb;
  v_short     jsonb;
  v_adult     boolean;
  v_subtotal  numeric(10, 2);
  v_version   text;
begin
  -- 1. Pedido repetido (clique duplo, rede instável): devolve o mesmo pedido.
  if v_key is null or length(v_key) not between 8 and 200 then
    perform private.order_error('invalid_payload', '{"field":"idempotency_key"}');
  end if;
  select * into v_existing from public.orders where idempotency_key = v_key;
  if found then
    if v_existing.customer_id is distinct from p_customer_id then
      perform private.order_error('idempotency_conflict');
    end if;
    return jsonb_build_object('code', v_existing.code, 'access_token', v_existing.access_token,
      'status', v_existing.status, 'total', v_existing.total, 'expires_at', v_existing.expires_at, 'repeated', true);
  end if;

  -- 2. Dados do cliente.
  if char_length(v_name) not between 3 and 120 then
    perform private.order_error('invalid_payload', '{"field":"name"}');
  end if;
  if char_length(v_email) > 254 or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    perform private.order_error('invalid_payload', '{"field":"email"}');
  end if;
  if char_length(v_phone) not between 10 and 13 then
    perform private.order_error('invalid_payload', '{"field":"phone"}');
  end if;
  begin
    v_payment := (p_payload ->> 'payment_method')::public.payment_method;
    v_birth := nullif(v_cust ->> 'birth_date', '')::date;
  exception when others then
    perform private.order_error('invalid_payload', '{"field":"payment_method/birth_date"}');
  end;
  if v_payment is null then
    perform private.order_error('invalid_payload', '{"field":"payment_method"}');
  end if;

  -- Limite de pedidos em aberto por e-mail: evita alguém "segurar" todo o estoque.
  if (select count(*) from public.orders
      where status = 'aguardando' and lower(contact_email) = v_email
        and created_at > now() - interval '24 hours') >= 5 then
    perform private.order_error('too_many_open_orders');
  end if;

  -- 3. Entrega: opção ativa; preço vem do banco.
  select * into v_ship from public.shipping_options
  where id = p_payload ->> 'shipping_option_id' and active;
  if not found then
    perform private.order_error('shipping_unavailable');
  end if;

  -- 4. Itens: soma quantidades repetidas; 1 a 50 produtos, 1 a 99 unidades cada.
  begin
    select jsonb_agg(jsonb_build_object('slug', slug, 'qty', qty) order by slug) into v_items
    from (
      select e ->> 'product' as slug, sum((e ->> 'quantity')::int) as qty
      from jsonb_array_elements(p_payload -> 'items') e
      group by 1
    ) s;
  exception when others then
    perform private.order_error('invalid_payload', '{"field":"items"}');
  end;
  if v_items is null or jsonb_array_length(v_items) > 50
     or exists (select 1 from jsonb_array_elements(v_items) e
                where e ->> 'slug' is null or (e ->> 'qty')::int not between 1 and 99) then
    perform private.order_error('invalid_payload', '{"field":"items"}');
  end if;

  -- Trava os produtos do pedido (ordem fixa evita impasse entre dois pedidos).
  perform 1 from public.products
  where slug in (select e ->> 'slug' from jsonb_array_elements(v_items) e)
  order by id
  for update;

  -- Produto inexistente, inativo ou +18 com a venda de álcool desligada.
  select jsonb_agg(e ->> 'slug') into v_missing
  from jsonb_array_elements(v_items) e
  left join public.products p on p.slug = e ->> 'slug'
  where p.id is null or not p.active
     or ((p.is_adult or private.category_is_adult(p.category_id)) and not private.alcohol_sales_enabled());
  if v_missing is not null then
    perform private.order_error('product_unavailable', jsonb_build_object('products', v_missing));
  end if;

  select jsonb_agg(jsonb_build_object('product', p.slug, 'name', p.name, 'available', p.stock)) into v_short
  from jsonb_array_elements(v_items) e
  join public.products p on p.slug = e ->> 'slug'
  where p.stock < (e ->> 'qty')::int;
  if v_short is not null then
    perform private.order_error('out_of_stock', jsonb_build_object('products', v_short));
  end if;

  -- Bebida alcoólica: data de nascimento e maioridade (Etapa 7 completa as regras).
  select bool_or(p.is_adult or private.category_is_adult(p.category_id)) into v_adult
  from jsonb_array_elements(v_items) e join public.products p on p.slug = e ->> 'slug';
  if v_adult and (v_birth is null or v_birth > (current_date - interval '18 years')::date) then
    perform private.order_error('age_required');
  end if;

  -- 5. Endereço (obrigatório só para entrega).
  if not v_ship.is_pickup then
    if regexp_replace(coalesce(v_addr ->> 'cep', ''), '\D', '', 'g') !~ '^[0-9]{8}$'
       or char_length(btrim(coalesce(v_addr ->> 'street', ''))) not between 1 and 200
       or char_length(btrim(coalesce(v_addr ->> 'number', ''))) not between 1 and 20
       or char_length(btrim(coalesce(v_addr ->> 'city', ''))) not between 1 and 120
       or char_length(coalesce(v_addr ->> 'complement', '')) > 120
       or char_length(coalesce(v_addr ->> 'district', '')) > 120
       or coalesce(v_addr ->> 'uf', '') not in (
         'AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA',
         'PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO') then
      perform private.order_error('invalid_payload', '{"field":"address"}');
    end if;
  end if;

  select * into v_settings from public.settings where id;
  v_version := nullif(v_settings.privacy_policy_version, '');

  -- 6. Grava pedido e itens com os preços do banco.
  select sum(p.final_price * (e ->> 'qty')::int) into v_subtotal
  from jsonb_array_elements(v_items) e join public.products p on p.slug = e ->> 'slug';

  perform set_config('app.status_source', 'cliente', true);
  perform set_config('app.status_note', 'Pedido criado no site', true);

  begin
    insert into public.orders (
      customer_id, payment_method, contact_name, contact_email, contact_phone,
      shipping_option_id, shipping_name, is_pickup,
      ship_cep, ship_street, ship_number, ship_complement, ship_district, ship_city, ship_uf,
      subtotal, shipping_price, total, birth_date, age_confirmed_at,
      privacy_policy_version, privacy_accepted_at, idempotency_key, expires_at)
    values (
      p_customer_id, v_payment, v_name, v_email, v_phone,
      v_ship.id, v_ship.name, v_ship.is_pickup,
      case when not v_ship.is_pickup then regexp_replace(v_addr ->> 'cep', '\D', '', 'g') end,
      case when not v_ship.is_pickup then btrim(v_addr ->> 'street') end,
      case when not v_ship.is_pickup then btrim(v_addr ->> 'number') end,
      case when not v_ship.is_pickup then btrim(coalesce(v_addr ->> 'complement', '')) else '' end,
      case when not v_ship.is_pickup then btrim(coalesce(v_addr ->> 'district', '')) else '' end,
      case when not v_ship.is_pickup then btrim(v_addr ->> 'city') end,
      case when not v_ship.is_pickup then v_addr ->> 'uf' end,
      v_subtotal, v_ship.price, v_subtotal + v_ship.price,
      case when v_adult then v_birth end,
      case when v_adult then now() end,
      case when (p_payload ->> 'privacy_accepted') = 'true' then v_version end,
      case when (p_payload ->> 'privacy_accepted') = 'true' and v_version is not null then now() end,
      v_key,
      now() + make_interval(hours => v_settings.order_expiry_hours))
    returning * into v_order;
  exception when unique_violation then
    -- Dois envios simultâneos com a mesma chave: o outro já gravou.
    select * into v_existing from public.orders where idempotency_key = v_key;
    if v_existing.customer_id is distinct from p_customer_id then
      perform private.order_error('idempotency_conflict');
    end if;
    return jsonb_build_object('code', v_existing.code, 'access_token', v_existing.access_token,
      'status', v_existing.status, 'total', v_existing.total, 'expires_at', v_existing.expires_at, 'repeated', true);
  end;

  insert into public.order_items (order_id, product_id, product_name, unit_price, quantity)
  select v_order.id, p.id, p.name, p.final_price, (e ->> 'qty')::int
  from jsonb_array_elements(v_items) e join public.products p on p.slug = e ->> 'slug';

  -- Reserva: o estoque sai agora e volta se o pedido for cancelado ou expirar.
  update public.products p
  set stock = p.stock - (e ->> 'qty')::int
  from jsonb_array_elements(v_items) e
  where p.slug = e ->> 'slug';

  return jsonb_build_object('code', v_order.code, 'access_token', v_order.access_token,
    'status', v_order.status, 'total', v_order.total, 'expires_at', v_order.expires_at, 'repeated', false);
end;
$$;

-- Só o servidor (Edge Function com a chave service_role) cria pedidos.
revoke all on function public.create_order(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.create_order(uuid, jsonb) to service_role;

-- ── Estoque acompanha o status ────────────────────────────────────────

-- Cancelar (ou expirar) devolve o estoque, se a mercadoria ainda não saiu.
create function private.restock_on_cancel()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'cancelado' and old.status in ('aguardando', 'aprovado', 'preparacao') then
    update public.products p
    set stock = p.stock + i.quantity
    from public.order_items i
    where i.order_id = new.id and i.product_id = p.id;
  end if;
  return null;
end;
$$;

-- Pedido cancelado não volta a valer: o estoque já foi devolvido. Faça um pedido novo.
create function private.block_reopen()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status = 'cancelado' and new.status <> 'cancelado' then
    raise exception 'Pedido % está cancelado e não pode ser reaberto', old.code using errcode = '22023';
  end if;
  return new;
end;
$$;

revoke all on function private.restock_on_cancel(), private.block_reopen() from public, anon, authenticated;

create trigger orders_block_reopen
  before update of status on public.orders
  for each row execute function private.block_reopen();

create trigger orders_restock_on_cancel
  after update of status on public.orders
  for each row
  when (old.status is distinct from new.status)
  execute function private.restock_on_cancel();

-- ── Expiração de pedidos não pagos ────────────────────────────────────

create function public.expire_orders()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  perform set_config('app.status_source', 'sistema', true);
  perform set_config('app.status_note', 'Pedido expirou sem pagamento', true);
  with due as (
    select id from public.orders
    where status = 'aguardando' and expires_at < now()
    order by expires_at
    limit 500
    for update skip locked
  )
  update public.orders o set status = 'cancelado'
  from due where o.id = due.id;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.expire_orders() from public, anon, authenticated;
grant execute on function public.expire_orders() to service_role;

-- Roda a cada 10 minutos no Supabase (pg_cron). Fora dele (testes locais), só a função existe.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
    perform cron.schedule('expirar-pedidos', '*/10 * * * *', 'select public.expire_orders()');
  end if;
end;
$$;
