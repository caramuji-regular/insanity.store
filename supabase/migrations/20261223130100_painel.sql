-- Etapa 8 · Painel administrativo de verdade.
--
-- • Dois papéis, os dois com verificação em duas etapas obrigatória (aal2):
--     admin    = dono: tudo.
--     catalogo = funcionário: produtos, fotos, estoque, categorias e países.
--                Preço, promoção, publicação (ativo) e +18 só o dono muda.
--                Produto novo cadastrado pelo funcionário nasce despublicado.
--   As regras valem no banco: chamar a API direto não passa disso.
-- • Registro de alterações (quem mudou o quê e quando) no catálogo, configurações e acessos.
-- • Pedidos: fluxo de status validado, rastreio obrigatório para "enviado", quem retirou
--   obrigatório para retirada na loja, comprovante de entrega (bucket privado) e alerta de
--   disputa. Tudo isso é prova em caso de "não recebi" / chargeback.

-- ── Papéis ────────────────────────────────────────────────────────────

create function private.staff_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when coalesce((select auth.jwt() ->> 'aal'), '') <> 'aal2' then null
    when exists (select 1 from public.user_roles where user_id = (select auth.uid()) and role::text = 'admin') then 'admin'
    when exists (select 1 from public.user_roles where user_id = (select auth.uid()) and role::text = 'catalogo') then 'catalogo'
  end;
$$;

create function private.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.staff_role() is not null;
$$;

create function private.is_catalog_only()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(private.staff_role() = 'catalogo', false);
$$;

revoke all on function private.staff_role(), private.is_staff(), private.is_catalog_only() from public;
grant execute on function private.staff_role(), private.is_staff(), private.is_catalog_only()
  to anon, authenticated, service_role;

create function public.staff_role()
returns text
language sql
stable
security invoker
set search_path = ''
as $$ select private.staff_role(); $$;

create function public.is_staff()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$ select private.is_staff(); $$;

revoke all on function public.staff_role(), public.is_staff() from public;
grant execute on function public.staff_role(), public.is_staff() to anon, authenticated, service_role;

-- Papéis só mudam pelas funções abaixo (que impedem o dono de se trancar fora).
revoke insert, update, delete on public.user_roles from authenticated;

-- ── Catálogo: funcionário entra, com limites ──────────────────────────

create policy "equipe vê todos os produtos" on public.products
  for select to authenticated using ((select private.is_staff()));
create policy "equipe cadastra produtos" on public.products
  for insert to authenticated with check ((select private.is_staff()));
create policy "equipe edita produtos" on public.products
  for update to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));
-- Excluir produto continua só com o dono ("admin gerencia produtos").

create policy "equipe gerencia fotos" on public.product_images
  for all to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));

create policy "equipe cadastra categorias" on public.categories
  for insert to authenticated with check ((select private.is_staff()));
create policy "equipe edita categorias" on public.categories
  for update to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));
create policy "equipe cadastra países" on public.countries
  for insert to authenticated with check ((select private.is_staff()));
create policy "equipe edita países" on public.countries
  for update to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));

create policy "equipe lista fotos de produtos" on storage.objects
  for select to authenticated using (bucket_id = 'product-images' and (select private.is_staff()));
create policy "equipe envia fotos de produtos" on storage.objects
  for insert to authenticated with check (bucket_id = 'product-images' and (select private.is_staff()));
create policy "equipe altera fotos de produtos" on storage.objects
  for update to authenticated using (bucket_id = 'product-images' and (select private.is_staff()))
  with check (bucket_id = 'product-images' and (select private.is_staff()));
create policy "equipe apaga fotos de produtos" on storage.objects
  for delete to authenticated using (bucket_id = 'product-images' and (select private.is_staff()));

-- O que só o dono muda no produto.
create function private.guard_product_staff()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not private.is_catalog_only() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    -- Produto novo do funcionário espera o dono conferir o preço e publicar.
    new.active := false;
    new.units_sold := 0;
    new.is_demo := false;
    return new;
  end if;
  if new.price is distinct from old.price or new.promo_price is distinct from old.promo_price
     or new.active is distinct from old.active or new.is_adult is distinct from old.is_adult
     or new.units_sold is distinct from old.units_sold or new.is_demo is distinct from old.is_demo then
    raise exception 'owner_only' using errcode = '42501',
      detail = 'Preço, promoção, publicação e +18: só o dono altera.';
  end if;
  return new;
end;
$$;

create trigger products_guard_staff
  before insert or update on public.products
  for each row execute function private.guard_product_staff();

create function private.guard_category_staff()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if private.is_catalog_only() and new.is_adult is distinct from old.is_adult then
    raise exception 'owner_only' using errcode = '42501', detail = 'Categoria +18: só o dono altera.';
  end if;
  return new;
end;
$$;

create trigger categories_guard_staff
  before update on public.categories
  for each row execute function private.guard_category_staff();

-- ── Registro de alterações ────────────────────────────────────────────

create table public.audit_log (
  id         bigint generated always as identity primary key,
  at         timestamptz not null default now(),
  user_id    uuid references auth.users (id) on delete set null,
  user_email text,
  entity     text not null,
  entity_id  text,
  action     text not null check (action in ('criou', 'alterou', 'removeu')),
  label      text,
  changes    jsonb
);

create index audit_log_at_idx on public.audit_log (at desc);
create index audit_log_entity_idx on public.audit_log (entity, entity_id, at desc);
create index audit_log_user_idx on public.audit_log (user_id);

alter table public.audit_log enable row level security;
grant select on public.audit_log to authenticated;
create policy "dono lê o registro de alterações" on public.audit_log
  for select to authenticated using ((select private.is_admin()));

create function private.audit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := auth.uid();
  v_old     jsonb;
  v_new     jsonb;
  v_changes jsonb;
begin
  -- Só ações de pessoas logadas. Vendas e tarefas do servidor já têm o próprio histórico.
  if v_uid is null then
    return null;
  end if;
  if tg_op <> 'INSERT' then v_old := to_jsonb(old) - 'updated_at' - 'units_sold'; end if;
  if tg_op <> 'DELETE' then v_new := to_jsonb(new) - 'updated_at' - 'units_sold'; end if;
  if tg_op = 'UPDATE' then
    select jsonb_object_agg(k, jsonb_build_array(v_old -> k, v_new -> k)) into v_changes
    from jsonb_object_keys(v_new) k
    where v_new -> k is distinct from v_old -> k;
    if v_changes is null then
      return null;
    end if;
  else
    v_changes := coalesce(v_new, v_old);
  end if;
  insert into public.audit_log (user_id, user_email, entity, entity_id, action, label, changes)
  values (
    v_uid,
    (select email from auth.users where id = v_uid),
    tg_table_name,
    coalesce(v_new ->> 'id', v_old ->> 'id', v_new ->> 'user_id', v_old ->> 'user_id'),
    case tg_op when 'INSERT' then 'criou' when 'UPDATE' then 'alterou' else 'removeu' end,
    left(coalesce(v_new ->> 'name', v_old ->> 'name', v_new ->> 'storage_path', v_old ->> 'storage_path',
                  v_new ->> 'role', v_old ->> 'role'), 200),
    v_changes
  );
  return null;
end;
$$;

revoke all on function private.audit(), private.guard_product_staff(), private.guard_category_staff()
  from public, anon, authenticated;

create trigger products_audit after insert or update or delete on public.products
  for each row execute function private.audit();
create trigger product_images_audit after insert or update or delete on public.product_images
  for each row execute function private.audit();
create trigger categories_audit after insert or update or delete on public.categories
  for each row execute function private.audit();
create trigger countries_audit after insert or update or delete on public.countries
  for each row execute function private.audit();
create trigger category_groups_audit after insert or update or delete on public.category_groups
  for each row execute function private.audit();
create trigger settings_audit after insert or update or delete on public.settings
  for each row execute function private.audit();
create trigger shipping_options_audit after insert or update or delete on public.shipping_options
  for each row execute function private.audit();
create trigger user_roles_audit after insert or update or delete on public.user_roles
  for each row execute function private.audit();

-- ── Pedidos: envio, entrega e provas ──────────────────────────────────

alter table public.orders
  add column tracking_code       text check (tracking_code is null or tracking_code ~ '^[A-Za-z0-9 .-]{4,60}$'),
  add column carrier             text check (char_length(carrier) <= 60),
  add column shipped_at          timestamptz,
  add column delivered_at        timestamptz,
  add column received_by         text check (char_length(received_by) <= 120),
  add column delivery_note       text check (char_length(delivery_note) <= 1000),
  add column delivery_proof_path text check (
    delivery_proof_path is null or delivery_proof_path ~ '^orders/[0-9a-f-]{36}/[A-Za-z0-9._-]{1,100}$'),
  add column admin_note          text check (char_length(admin_note) <= 2000);

-- Disputa aberta no Mercado Pago também vira alerta.
alter table public.orders drop constraint orders_payment_issue_check;
alter table public.orders add constraint orders_payment_issue_check check (payment_issue is null or payment_issue in (
  'valor_divergente', 'pago_apos_cancelamento', 'estorno_apos_envio', 'pagamento_duplicado', 'em_disputa'));

-- Ninguém grava pedido, item ou histórico pela API: só o servidor e as funções abaixo.
-- O dono altera apenas os campos de acompanhamento (status passa por admin_set_order_status).
revoke insert, update, delete on public.orders, public.order_items from authenticated;
revoke insert on public.order_status_history from authenticated;
grant update (tracking_code, carrier, received_by, delivery_note, delivery_proof_path, admin_note, payment_issue)
  on public.orders to authenticated;

-- Fluxo de status (vale para todos: dono, aviso de pagamento e expiração).
create function private.order_status_flow()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_next text[];
begin
  if new.status = old.status then
    return new;
  end if;
  v_next := case old.status::text
    when 'aguardando' then array['aprovado', 'cancelado']
    when 'aprovado'   then array['preparacao', 'enviado', 'entregue', 'cancelado']
    when 'preparacao' then array['enviado', 'entregue', 'cancelado']
    when 'enviado'    then array['entregue', 'cancelado']
    else array[]::text[]
  end;
  if not (new.status::text = any (v_next)) then
    perform private.order_error('invalid_transition',
      jsonb_build_object('from', old.status, 'to', new.status));
  end if;
  if new.status = 'enviado' then
    if new.is_pickup then
      perform private.order_error('invalid_transition', '{"reason":"retirada não é enviada"}');
    end if;
    if coalesce(btrim(new.tracking_code), '') = '' then
      perform private.order_error('tracking_required');
    end if;
    new.shipped_at := coalesce(new.shipped_at, now());
  end if;
  if new.status = 'entregue' then
    if not new.is_pickup and old.status <> 'enviado' then
      perform private.order_error('invalid_transition', '{"reason":"entrega precisa passar por enviado"}');
    end if;
    if new.is_pickup and coalesce(btrim(new.received_by), '') = '' then
      perform private.order_error('receiver_required');
    end if;
    new.delivered_at := coalesce(new.delivered_at, now());
  end if;
  return new;
end;
$$;

revoke all on function private.order_status_flow() from public, anon, authenticated;

create trigger orders_status_flow
  before update of status on public.orders
  for each row execute function private.order_status_flow();

-- Mudança de status pelo dono, com observação no histórico.
create function public.admin_set_order_status(
  p_order_id uuid, p_status public.order_status, p_note text default null,
  p_tracking_code text default null, p_carrier text default null, p_received_by text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
  v_note  text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if not private.is_admin() then
    raise exception 'Acesso negado' using errcode = '42501';
  end if;
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    perform private.order_error('order_not_found');
  end if;
  if char_length(v_note) > 500 then
    perform private.order_error('invalid_payload', '{"field":"note"}');
  end if;
  -- Aprovar sem o Mercado Pago (ex.: Pix recebido no balcão) ou cancelar exige o motivo.
  if p_status in ('aprovado', 'cancelado') and v_order.status <> p_status and coalesce(char_length(v_note), 0) < 3 then
    perform private.order_error('note_required');
  end if;

  update public.orders set
    tracking_code = coalesce(nullif(btrim(p_tracking_code), ''), tracking_code),
    carrier       = coalesce(nullif(btrim(p_carrier), ''), carrier),
    received_by   = coalesce(nullif(btrim(p_received_by), ''), received_by)
  where id = p_order_id;

  perform set_config('app.status_source', 'admin', true);
  perform set_config('app.status_note', coalesce(v_note, ''), true);
  update public.orders set status = p_status where id = p_order_id and status <> p_status;

  select * into v_order from public.orders where id = p_order_id;
  return jsonb_build_object('code', v_order.code, 'status', v_order.status);
end;
$$;

revoke all on function public.admin_set_order_status(uuid, public.order_status, text, text, text, text) from public, anon;
grant execute on function public.admin_set_order_status(uuid, public.order_status, text, text, text, text)
  to authenticated, service_role;

-- Comprovantes de entrega: bucket privado, só o dono lê e envia.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('delivery-proofs', 'delivery-proofs', false, 5242880,
        array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update
set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "dono lê comprovantes" on storage.objects
  for select to authenticated using (bucket_id = 'delivery-proofs' and (select private.is_admin()));
create policy "dono envia comprovantes" on storage.objects
  for insert to authenticated with check (bucket_id = 'delivery-proofs' and (select private.is_admin()));
create policy "dono apaga comprovantes" on storage.objects
  for delete to authenticated using (bucket_id = 'delivery-proofs' and (select private.is_admin()));

-- ── Pagamento em disputa ──────────────────────────────────────────────
-- Igual à Etapa 5, mais: pagamento "in_mediation" (reclamação aberta) marca o pedido.

create or replace function public.apply_payment(p_order_code text, p_payment jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order    public.orders;
  v_id       text := p_payment ->> 'id';
  v_status   text := p_payment ->> 'status';
  v_amount   numeric(10, 2);
  v_currency text := upper(coalesce(p_payment ->> 'currency_id', ''));
  v_type     text := p_payment ->> 'payment_type_id';
  v_prev     text;
  v_method   public.payment_method;
  v_hold     timestamptz;
  v_result   text := 'registrado';
begin
  begin
    v_amount := (p_payment ->> 'transaction_amount')::numeric(10, 2);
  exception when others then
    perform private.order_error('invalid_payload', '{"field":"transaction_amount"}');
  end;
  if v_id !~ '^[0-9]{1,30}$' or v_amount is null or v_status is null then
    perform private.order_error('invalid_payload');
  end if;

  select * into v_order from public.orders where code = p_order_code for update;
  if not found then
    perform private.order_error('order_not_found');
  end if;

  select status into v_prev from public.payments
  where provider = 'mercadopago' and provider_payment_id = v_id;
  if found and v_prev = v_status then
    return jsonb_build_object('order', v_order.code, 'status', v_order.status, 'result', 'sem_mudanca');
  end if;

  insert into public.payments (order_id, provider_payment_id, status, status_detail, payment_type,
                               payment_method_id, amount, currency, approved_at)
  values (v_order.id, v_id, v_status, left(p_payment ->> 'status_detail', 100), left(v_type, 40),
          left(p_payment ->> 'payment_method_id', 40), v_amount, v_currency,
          nullif(p_payment ->> 'date_approved', '')::timestamptz)
  on conflict (provider, provider_payment_id) do update
    set status = excluded.status, status_detail = excluded.status_detail,
        payment_type = excluded.payment_type, payment_method_id = excluded.payment_method_id,
        amount = excluded.amount, currency = excluded.currency, approved_at = excluded.approved_at;

  perform set_config('app.status_source', 'webhook', true);

  if v_status = 'approved' then
    if v_amount <> v_order.total or v_currency <> 'BRL' then
      update public.orders set payment_issue = 'valor_divergente' where id = v_order.id;
      v_result := 'valor_divergente';
    elsif v_order.status = 'aguardando' then
      v_method := case v_type
        when 'bank_transfer' then 'pix' when 'ticket' then 'boleto'
        when 'credit_card' then 'cartao' when 'debit_card' then 'cartao'
        else v_order.payment_method end;
      perform set_config('app.status_note', 'Pagamento aprovado no Mercado Pago (nº ' || v_id || ')', true);
      update public.orders
      set status = 'aprovado', paid_at = coalesce(nullif(p_payment ->> 'date_approved', '')::timestamptz, now()),
          payment_method = v_method, expires_at = null
      where id = v_order.id;
      v_result := 'aprovado';
    elsif exists (select 1 from public.payments
                  where order_id = v_order.id and status = 'approved' and provider_payment_id <> v_id) then
      update public.orders set payment_issue = 'pagamento_duplicado' where id = v_order.id;
      v_result := 'pagamento_duplicado';
    elsif v_order.status = 'cancelado' then
      update public.orders set payment_issue = 'pago_apos_cancelamento' where id = v_order.id;
      v_result := 'pago_apos_cancelamento';
    end if;

  elsif v_status = 'in_mediation' then
    -- Reclamação/contestação aberta: a loja precisa responder com as provas de entrega.
    update public.orders set payment_issue = 'em_disputa' where id = v_order.id;
    v_result := 'em_disputa';

  elsif v_status in ('refunded', 'charged_back') then
    if v_order.status in ('aguardando', 'aprovado', 'preparacao') then
      perform set_config('app.status_note',
        case v_status when 'refunded' then 'Pagamento devolvido' else 'Contestação no cartão (chargeback)' end
        || ' no Mercado Pago (nº ' || v_id || ')', true);
      update public.orders set status = 'cancelado' where id = v_order.id;
      v_result := 'cancelado';
    elsif v_order.status in ('enviado', 'entregue') then
      update public.orders set payment_issue = 'estorno_apos_envio' where id = v_order.id;
      v_result := 'estorno_apos_envio';
    end if;

  elsif v_status in ('pending', 'in_process', 'authorized') and v_order.status = 'aguardando' then
    v_hold := least(nullif(p_payment ->> 'date_of_expiration', '')::timestamptz + interval '1 day',
                    v_order.created_at + interval '7 days');
    if v_hold > v_order.expires_at then
      update public.orders set expires_at = v_hold where id = v_order.id;
    end if;
  end if;

  select * into v_order from public.orders where id = v_order.id;
  return jsonb_build_object('order', v_order.code, 'status', v_order.status, 'result', v_result);
end;
$$;

revoke all on function public.apply_payment(text, jsonb) from public, anon, authenticated;
grant execute on function public.apply_payment(text, jsonb) to service_role;

-- ── Equipe (acessos ao painel) ────────────────────────────────────────

create function public.admin_list_staff()
returns table (user_id uuid, email text, role text, mfa boolean, since timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'Acesso negado' using errcode = '42501';
  end if;
  return query
    select r.user_id, u.email::text, r.role::text,
           exists (select 1 from auth.mfa_factors f where f.user_id = r.user_id and f.status::text = 'verified'),
           r.created_at
    from public.user_roles r
    join auth.users u on u.id = r.user_id
    order by r.role, u.email;
end;
$$;

-- Dá acesso a quem já criou conta no site. Uma pessoa tem um papel só.
create function public.admin_set_role(p_email text, p_role text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
begin
  if not private.is_admin() then
    raise exception 'Acesso negado' using errcode = '42501';
  end if;
  if p_role not in ('admin', 'catalogo') then
    perform private.order_error('invalid_payload', '{"field":"role"}');
  end if;
  select id into v_uid from auth.users where lower(email) = lower(btrim(coalesce(p_email, '')));
  if v_uid is null then
    perform private.order_error('user_not_found');
  end if;
  if v_uid = auth.uid() and p_role <> 'admin' then
    perform private.order_error('cannot_change_self');
  end if;
  delete from public.user_roles where user_id = v_uid and role::text <> p_role;
  insert into public.user_roles (user_id, role) values (v_uid, p_role::public.app_role)
  on conflict do nothing;
  return jsonb_build_object('user_id', v_uid, 'role', p_role);
end;
$$;

create function public.admin_remove_role(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'Acesso negado' using errcode = '42501';
  end if;
  -- O dono não tira o próprio acesso: sempre sobra pelo menos um dono.
  if p_user_id = auth.uid() then
    perform private.order_error('cannot_change_self');
  end if;
  delete from public.user_roles where user_id = p_user_id;
end;
$$;

revoke all on function public.admin_list_staff(), public.admin_set_role(text, text), public.admin_remove_role(uuid)
  from public, anon;
grant execute on function public.admin_list_staff(), public.admin_set_role(text, text), public.admin_remove_role(uuid)
  to authenticated, service_role;

-- ── Resumo do painel ──────────────────────────────────────────────────

create function public.admin_dashboard()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_low    integer := coalesce((select low_stock_threshold from public.settings where id), 5);
  v_result jsonb;
begin
  if not private.is_staff() then
    raise exception 'Acesso negado' using errcode = '42501';
  end if;
  select jsonb_build_object(
    'products_active',   count(*) filter (where active),
    'products_inactive', count(*) filter (where not active),
    'low_stock',         count(*) filter (where active and stock between 1 and v_low),
    'out_of_stock',      count(*) filter (where active and stock = 0)
  ) into v_result from public.products;

  if private.is_admin() then
    v_result := v_result || (
      select jsonb_build_object(
        'awaiting',    count(*) filter (where status = 'aguardando'),
        'to_ship',     count(*) filter (where status in ('aprovado', 'preparacao')),
        'shipped',     count(*) filter (where status = 'enviado'),
        'issues',      count(*) filter (where payment_issue is not null),
        'today',       count(*) filter (where created_at >= date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo'),
        'paid_30d',    count(*) filter (where paid_at >= now() - interval '30 days' and status <> 'cancelado'),
        'revenue_30d', coalesce(sum(total) filter (where paid_at >= now() - interval '30 days' and status <> 'cancelado'), 0)
      ) from public.orders where not is_demo
    ) || jsonb_build_object('daily', (
      select coalesce(jsonb_agg(jsonb_build_object('day', d.day::date, 'total', coalesce(s.total, 0), 'count', coalesce(s.n, 0)) order by d.day), '[]'::jsonb)
      from generate_series((now() at time zone 'America/Sao_Paulo')::date - 13,
                           (now() at time zone 'America/Sao_Paulo')::date, interval '1 day') as d(day)
      left join (
        select (paid_at at time zone 'America/Sao_Paulo')::date as day, sum(total) as total, count(*) as n
        from public.orders
        where paid_at >= now() - interval '15 days' and status <> 'cancelado' and not is_demo
        group by 1
      ) s on s.day = d.day::date
    ));
  end if;
  return v_result;
end;
$$;

revoke all on function public.admin_dashboard() from public, anon;
grant execute on function public.admin_dashboard() to authenticated, service_role;
