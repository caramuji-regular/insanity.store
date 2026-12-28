-- Etapa 6 · Frete pelo Melhor Envio (cotação, etiqueta e rastreio).
--
-- • Cotação: a Edge Function shipping-quote lê peso, medidas e preço dos produtos AQUI
--   (shipping_quote_items), pede a cotação ao Melhor Envio e salva o resultado
--   (save_shipping_quote). O pedido só aceita uma cotação salva, válida por 30 minutos,
--   do mesmo CEP e dos mesmos itens: o preço do frete nunca vem do navegador.
-- • Etiqueta: só o dono, só com o pedido pago (pagamento aprovado com o valor certo e sem
--   pendência). Uma etiqueta por pedido, com trava contra compra duplicada (label_begin).
-- • Rastreio: o aviso do Melhor Envio (webhook assinado) ou a consulta manual gravam o
--   status; postado com código de rastreio → pedido "Enviado"; entregue → "Entregue".
-- • Tokens OAuth do Melhor Envio ficam no schema private (fora da API). O client secret
--   fica só nos segredos das Edge Functions.

-- ── Configuração do envio (só o dono vê: tem documento e endereço do remetente) ──

create table public.shipping_config (
  id                      boolean primary key default true check (id),
  origin_cep              text not null default '' check (origin_cep = '' or origin_cep ~ '^[0-9]{8}$'),
  sender_name             text not null default '' check (char_length(sender_name) <= 120),
  sender_phone            text not null default '' check (sender_phone = '' or sender_phone ~ '^[0-9]{10,13}$'),
  sender_email            text not null default '' check (char_length(sender_email) <= 254),
  sender_document         text not null default '' check (sender_document = '' or sender_document ~ '^[0-9]{11}$'),
  sender_company_document text not null default '' check (sender_company_document = '' or sender_company_document ~ '^[0-9]{14}$'),
  sender_state_register   text not null default '' check (char_length(sender_state_register) <= 30),
  sender_street           text not null default '' check (char_length(sender_street) <= 200),
  sender_number           text not null default '' check (char_length(sender_number) <= 20),
  sender_complement       text not null default '' check (char_length(sender_complement) <= 120),
  sender_district         text not null default '' check (char_length(sender_district) <= 120),
  sender_city             text not null default '' check (char_length(sender_city) <= 120),
  sender_uf               text not null default '' check (sender_uf = '' or sender_uf ~ '^[A-Z]{2}$'),
  -- Declaração de conteúdo (envio sem NF-e). Só para pessoa física ou empresa NÃO
  -- contribuinte de ICMS. Desligado: a etiqueta exige a chave da NF-e no pedido.
  non_commercial          boolean not null default false,
  receipt                 boolean not null default false,  -- aviso de recebimento
  own_hand                boolean not null default false,  -- mão própria
  updated_at              timestamptz not null default now()
);

comment on table public.shipping_config is
  'Origem do frete e remetente das etiquetas (Melhor Envio). Campos vazios = o dono ainda precisa preencher.';

insert into public.shipping_config (id) values (true);

create trigger shipping_config_updated_at
  before update on public.shipping_config
  for each row execute function public.set_updated_at();
create trigger shipping_config_audit after insert or update or delete on public.shipping_config
  for each row execute function private.audit();

alter table public.shipping_config enable row level security;
create policy "dono lê a configuração de envio" on public.shipping_config
  for select to authenticated using ((select private.is_admin()));
create policy "dono altera a configuração de envio" on public.shipping_config
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
grant select, update on public.shipping_config to authenticated;
grant all on public.shipping_config to service_role;

-- Opção de entrega usada pelos pedidos cotados no Melhor Envio. Fica inativa: não aparece
-- na lista de opções fixas e só é aceita junto com uma cotação válida.
insert into public.shipping_options (id, name, delivery_estimate, price, is_pickup, active, sort_order)
values ('melhor-envio', 'Entrega (Melhor Envio)', '', 0, false, false, 50)
on conflict (id) do nothing;

-- As entregas de demonstração (preço fixo) saem do checkout: o frete agora é por CEP.
update public.shipping_options set active = false where is_demo and not is_pickup;

-- ── Pedido: entrega cotada e nota fiscal ──────────────────────────────

alter table public.orders
  add column shipping_service_id   integer,
  add column shipping_company      text check (char_length(shipping_company) <= 60),
  add column shipping_delivery_min integer check (shipping_delivery_min >= 0),
  add column shipping_delivery_max integer check (shipping_delivery_max >= 0),
  add column shipping_quote        jsonb,
  add column invoice_key           text check (invoice_key is null or invoice_key ~ '^[0-9]{44}$'),
  -- CPF de quem recebe: a etiqueta do Melhor Envio exige o documento do destinatário.
  add column ship_document         text check (ship_document is null or ship_document ~ '^[0-9]{11}$');

comment on column public.orders.shipping_quote is
  'Cotação escolhida pelo cliente (Melhor Envio): serviço, transportadora, preço, prazo e pacotes.';
comment on column public.orders.ship_document is 'CPF do destinatário (só números), exigido na etiqueta de envio.';
comment on column public.orders.invoice_key is 'Chave da NF-e (44 dígitos), exigida na etiqueta de envio comercial.';

grant update (invoice_key) on public.orders to authenticated;

-- CPF válido (dígitos verificadores).
create function private.valid_cpf(p text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  d int[];
  s int;
  r int;
begin
  if p is null or p !~ '^[0-9]{11}$' or p ~ '^(.)\1{10}$' then
    return false;
  end if;
  d := regexp_split_to_array(p, '')::int[];
  s := 0;
  for i in 1..9 loop s := s + d[i] * (11 - i); end loop;
  r := (s * 10) % 11;
  if r = 10 then r := 0; end if;
  if r <> d[10] then return false; end if;
  s := 0;
  for i in 1..10 loop s := s + d[i] * (12 - i); end loop;
  r := (s * 10) % 11;
  if r = 10 then r := 0; end if;
  return r = d[11];
end;
$$;

revoke all on function private.valid_cpf(text) from public, anon, authenticated;

-- ── Cotações salvas (só o servidor lê e grava) ────────────────────────

create table public.shipping_quotes (
  id         uuid primary key default gen_random_uuid(),
  cep_from   text not null check (cep_from ~ '^[0-9]{8}$'),
  cep_to     text not null check (cep_to ~ '^[0-9]{8}$'),
  items      jsonb not null,  -- [{slug, qty}] na mesma forma que create_order normaliza
  options    jsonb not null,  -- [{service_id, name, company, company_picture, price, delivery_min, delivery_max, packages}]
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 minutes'
);

create index shipping_quotes_expires_idx on public.shipping_quotes (expires_at);
alter table public.shipping_quotes enable row level security;
revoke all on public.shipping_quotes from anon, authenticated;
grant all on public.shipping_quotes to service_role;

-- Normaliza os itens do carrinho e devolve o que a cotação precisa saber de cada produto.
create function public.shipping_quote_items(p_items jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_items jsonb;
begin
  begin
    select jsonb_agg(jsonb_build_object('slug', slug, 'qty', qty) order by slug) into v_items
    from (
      select e ->> 'product' as slug, sum((e ->> 'quantity')::int) as qty
      from jsonb_array_elements(p_items) e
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

  return jsonb_build_object(
    'items', v_items,
    'cep_from', (select nullif(origin_cep, '') from public.shipping_config where id),
    'products', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'slug', p.slug, 'qty', (e ->> 'qty')::int, 'unit_price', p.final_price,
        'weight_grams', p.weight_grams, 'length_cm', p.length_cm, 'width_cm', p.width_cm, 'height_cm', p.height_cm)
        order by p.slug), '[]'::jsonb)
      from jsonb_array_elements(v_items) e
      join public.products p on p.slug = e ->> 'slug'
      where p.active
        and not ((p.is_adult or private.category_is_adult(p.category_id)) and not private.alcohol_sales_enabled())),
    'unavailable', (
      select coalesce(jsonb_agg(e ->> 'slug'), '[]'::jsonb)
      from jsonb_array_elements(v_items) e
      left join public.products p on p.slug = e ->> 'slug'
      where p.id is null or not p.active
         or ((p.is_adult or private.category_is_adult(p.category_id)) and not private.alcohol_sales_enabled())),
    'missing_dimensions', (
      select coalesce(jsonb_agg(p.slug), '[]'::jsonb)
      from jsonb_array_elements(v_items) e
      join public.products p on p.slug = e ->> 'slug'
      where p.weight_grams is null or p.length_cm is null or p.width_cm is null or p.height_cm is null)
  );
end;
$$;

-- Grava a cotação (validade de 30 minutos) e apaga as vencidas há mais de 1 dia.
create function public.save_shipping_quote(p_cep_from text, p_cep_to text, p_items jsonb, p_options jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if jsonb_typeof(p_options) <> 'array' or jsonb_typeof(p_items) <> 'array' then
    perform private.order_error('invalid_payload', '{"field":"options"}');
  end if;
  delete from public.shipping_quotes where expires_at < now() - interval '1 day';
  insert into public.shipping_quotes (cep_from, cep_to, items, options)
  values (p_cep_from, p_cep_to, p_items, p_options)
  returning id into v_id;
  return v_id;
end;
$$;

revoke all on function public.shipping_quote_items(jsonb), public.save_shipping_quote(text, text, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.shipping_quote_items(jsonb), public.save_shipping_quote(text, text, jsonb, jsonb)
  to service_role;

-- ── Criar pedido (Etapa 4) agora aceita a cotação do Melhor Envio ─────

create or replace function public.create_order(p_customer_id uuid, p_payload jsonb)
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
  v_quote_id  uuid;
  v_service   integer;
  v_quote     public.shipping_quotes;
  v_opt       jsonb;
  v_ship_name text;
  v_ship_price numeric(10, 2);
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

  -- 3. Entrega. Duas formas:
  --    • opção fixa ativa (retirada na loja): preço vem de shipping_options;
  --    • cotação do Melhor Envio (shipping_quote_id + shipping_service_id): preço vem da
  --      cotação salva pelo servidor (shipping_quotes), conferida mais abaixo.
  if nullif(p_payload ->> 'shipping_quote_id', '') is not null then
    begin
      v_quote_id := (p_payload ->> 'shipping_quote_id')::uuid;
      v_service := (p_payload ->> 'shipping_service_id')::integer;
    exception when others then
      perform private.order_error('invalid_payload', '{"field":"shipping"}');
    end;
    if v_service is null then
      perform private.order_error('invalid_payload', '{"field":"shipping_service_id"}');
    end if;
    select * into v_ship from public.shipping_options where id = 'melhor-envio';
  else
    select * into v_ship from public.shipping_options
    where id = p_payload ->> 'shipping_option_id' and active and id <> 'melhor-envio';
  end if;
  if not found then
    perform private.order_error('shipping_unavailable');
  end if;
  v_ship_name := v_ship.name;
  v_ship_price := v_ship.price;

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

  -- 5b. Cotação do Melhor Envio: válida (30 min), do mesmo CEP e dos mesmos itens.
  if v_quote_id is not null then
    select * into v_quote from public.shipping_quotes where id = v_quote_id;
    if not found or v_quote.expires_at < now() then
      perform private.order_error('shipping_quote_expired');
    end if;
    if v_quote.cep_to <> regexp_replace(v_addr ->> 'cep', '\D', '', 'g') or v_quote.items <> v_items then
      perform private.order_error('shipping_quote_mismatch');
    end if;
    select o into v_opt from jsonb_array_elements(v_quote.options) o
    where (o ->> 'service_id')::integer = v_service;
    if v_opt is null then
      perform private.order_error('shipping_unavailable');
    end if;
    v_ship_price := (v_opt ->> 'price')::numeric(10, 2);
    -- A etiqueta exige bairro e CPF de quem recebe.
    if char_length(btrim(coalesce(v_addr ->> 'district', ''))) < 2 then
      perform private.order_error('invalid_payload', '{"field":"address.district"}');
    end if;
    if not private.valid_cpf(regexp_replace(coalesce(v_addr ->> 'document', ''), '\D', '', 'g')) then
      perform private.order_error('invalid_payload', '{"field":"address.document"}');
    end if;
    v_ship_name := left(btrim(coalesce(v_opt ->> 'company', '') || ' ' || coalesce(v_opt ->> 'name', '')), 120);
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
      privacy_policy_version, privacy_accepted_at, idempotency_key, expires_at,
      shipping_service_id, shipping_company, shipping_delivery_min, shipping_delivery_max, shipping_quote, ship_document)
    values (
      p_customer_id, v_payment, v_name, v_email, v_phone,
      v_ship.id, v_ship_name, v_ship.is_pickup,
      case when not v_ship.is_pickup then regexp_replace(v_addr ->> 'cep', '\D', '', 'g') end,
      case when not v_ship.is_pickup then btrim(v_addr ->> 'street') end,
      case when not v_ship.is_pickup then btrim(v_addr ->> 'number') end,
      case when not v_ship.is_pickup then btrim(coalesce(v_addr ->> 'complement', '')) else '' end,
      case when not v_ship.is_pickup then btrim(coalesce(v_addr ->> 'district', '')) else '' end,
      case when not v_ship.is_pickup then btrim(v_addr ->> 'city') end,
      case when not v_ship.is_pickup then v_addr ->> 'uf' end,
      v_subtotal, v_ship_price, v_subtotal + v_ship_price,
      case when v_adult then v_birth end,
      case when v_adult then now() end,
      case when (p_payload ->> 'privacy_accepted') = 'true' then v_version end,
      case when (p_payload ->> 'privacy_accepted') = 'true' and v_version is not null then now() end,
      v_key,
      now() + make_interval(hours => v_settings.order_expiry_hours),
      v_service,
      left(v_opt ->> 'company', 60),
      (v_opt ->> 'delivery_min')::integer,
      (v_opt ->> 'delivery_max')::integer,
      case when v_opt is not null then v_opt || jsonb_build_object(
        'quote_id', v_quote.id, 'cep_from', v_quote.cep_from, 'quoted_at', v_quote.created_at) end,
      case when v_quote_id is not null then regexp_replace(v_addr ->> 'document', '\D', '', 'g') end)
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


revoke all on function public.create_order(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.create_order(uuid, jsonb) to service_role;

-- ── Conexão com o Melhor Envio (OAuth 2.0) ───────────────────────────
-- Tokens só no schema private, sem acesso pela API. O servidor lê e grava pelas funções
-- abaixo, que só a chave service_role executa.

create table private.me_auth (
  id                 boolean primary key default true check (id),
  env                text not null check (env in ('sandbox', 'production')),
  access_token       text not null,
  refresh_token      text not null,
  expires_at         timestamptz not null,
  refresh_expires_at timestamptz not null,
  scope              text not null default '',
  connected_by       uuid references auth.users (id) on delete set null,
  connected_at       timestamptz not null default now(),
  refreshed_at       timestamptz
);

create table private.me_oauth_states (
  state_hash text primary key,
  created_by uuid not null references auth.users (id) on delete cascade,
  expires_at timestamptz not null default now() + interval '10 minutes'
);

create table private.me_jobs (
  name     text primary key,
  last_run timestamptz not null
);

revoke all on private.me_auth, private.me_oauth_states, private.me_jobs from public, anon, authenticated, service_role;

-- Dono pede para conectar: gera um "state" de uso único (10 min) preso ao usuário.
create function public.me_oauth_state_create()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_state text := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
begin
  if not private.is_admin() then
    raise exception 'Acesso negado' using errcode = '42501';
  end if;
  delete from private.me_oauth_states where expires_at < now();
  insert into private.me_oauth_states (state_hash, created_by)
  values (encode(sha256(convert_to(v_state, 'UTF8')), 'hex'), auth.uid());
  return v_state;
end;
$$;

-- Retorno do Melhor Envio: confere e consome o state. Devolve quem pediu (ou null).
create function public.me_oauth_state_consume(p_state text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
begin
  delete from private.me_oauth_states
  where state_hash = encode(sha256(convert_to(coalesce(p_state, ''), 'UTF8')), 'hex')
    and expires_at >= now()
  returning created_by into v_user;
  return v_user;
end;
$$;

create function public.me_auth_get()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select to_jsonb(a) from private.me_auth a where id;
$$;

-- Grava tokens novos. Com p_expected_refresh (renovação), só grava se ninguém renovou
-- antes: duas renovações ao mesmo tempo não se atropelam.
create function public.me_auth_save(
  p_env text, p_access text, p_refresh text, p_expires_in integer, p_scope text,
  p_connected_by uuid default null, p_expected_refresh text default null)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(p_access, '') = '' or coalesce(p_refresh, '') = '' or coalesce(p_expires_in, 0) <= 0 then
    perform private.order_error('invalid_payload', '{"field":"token"}');
  end if;
  if p_expected_refresh is not null then
    update private.me_auth set
      env = p_env, access_token = p_access, refresh_token = p_refresh,
      expires_at = now() + make_interval(secs => p_expires_in),
      refresh_expires_at = now() + interval '45 days',
      scope = coalesce(nullif(p_scope, ''), scope), refreshed_at = now()
    where id and refresh_token = p_expected_refresh;
    return found;
  end if;
  insert into private.me_auth (id, env, access_token, refresh_token, expires_at, refresh_expires_at, scope, connected_by)
  values (true, p_env, p_access, p_refresh, now() + make_interval(secs => p_expires_in), now() + interval '45 days',
          coalesce(p_scope, ''), p_connected_by)
  on conflict (id) do update set
    env = excluded.env, access_token = excluded.access_token, refresh_token = excluded.refresh_token,
    expires_at = excluded.expires_at, refresh_expires_at = excluded.refresh_expires_at, scope = excluded.scope,
    connected_by = excluded.connected_by, connected_at = now(), refreshed_at = null;
  return true;
end;
$$;

-- Situação da conexão para o painel (sem tokens).
create function public.me_connection_status()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'Acesso negado' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_build_object('connected', true, 'env', env, 'expires_at', expires_at,
      'refresh_expires_at', refresh_expires_at, 'connected_at', connected_at, 'refreshed_at', refreshed_at,
      'scope', scope)
    from private.me_auth where id), jsonb_build_object('connected', false));
end;
$$;

create function public.me_disconnect()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'Acesso negado' using errcode = '42501';
  end if;
  delete from private.me_auth;
end;
$$;

-- Tarefas periódicas (renovar token, atualizar rastreio): roda no máximo 1 vez por intervalo.
create function public.me_job_due(p_name text, p_every interval)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into private.me_jobs (name, last_run) values (p_name, now())
  on conflict (name) do update set last_run = now()
  where private.me_jobs.last_run < now() - p_every;
  return found;
end;
$$;

revoke all on function public.me_oauth_state_consume(text), public.me_auth_get(),
  public.me_auth_save(text, text, text, integer, text, uuid, text), public.me_job_due(text, interval)
  from public, anon, authenticated;
grant execute on function public.me_oauth_state_consume(text), public.me_auth_get(),
  public.me_auth_save(text, text, text, integer, text, uuid, text), public.me_job_due(text, interval)
  to service_role;
revoke all on function public.me_oauth_state_create(), public.me_connection_status(), public.me_disconnect()
  from public, anon;
grant execute on function public.me_oauth_state_create(), public.me_connection_status(), public.me_disconnect()
  to authenticated, service_role;

-- ── Etiquetas ─────────────────────────────────────────────────────────

create table public.shipments (
  order_id        uuid primary key references public.orders (id) on delete cascade,
  me_order_id     text unique check (me_order_id ~ '^[0-9a-f-]{36}$'),
  protocol        text check (char_length(protocol) <= 60),
  service_id      integer not null,
  price           numeric(10, 2),
  insurance_value numeric(10, 2),
  -- Etapa da compra feita por nós: novo → carrinho → pago → gerado. Repetir continua daqui.
  step            text not null default 'novo' check (step in ('novo', 'carrinho', 'pago', 'gerado', 'cancelado')),
  status          text check (char_length(status) <= 30),  -- status no Melhor Envio
  tracking        text check (char_length(tracking) <= 60),
  tracking_url    text check (char_length(tracking_url) <= 300),
  paid_at         timestamptz,
  generated_at    timestamptz,
  posted_at       timestamptz,
  delivered_at    timestamptz,
  canceled_at     timestamptz,
  locked_until    timestamptz,
  last_error      text check (char_length(last_error) <= 500),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create trigger shipments_updated_at
  before update on public.shipments
  for each row execute function public.set_updated_at();

alter table public.shipments enable row level security;
create policy "dono lê as etiquetas" on public.shipments
  for select to authenticated using ((select private.is_admin()));
revoke insert, update, delete on public.shipments from anon, authenticated;
grant select on public.shipments to authenticated;
grant all on public.shipments to service_role;

-- Avisos do Melhor Envio já recebidos (o mesmo aviso repetido não muda nada).
create table public.shipment_events (
  id          bigint generated always as identity primary key,
  me_order_id text not null,
  event       text not null check (char_length(event) <= 40),
  status      text check (char_length(status) <= 30),
  source      text not null check (source in ('webhook', 'consulta')),
  received_at timestamptz not null default now(),
  unique (me_order_id, event, status)
);

alter table public.shipment_events enable row level security;
create policy "dono lê os avisos de envio" on public.shipment_events
  for select to authenticated using ((select private.is_admin()));
revoke insert, update, delete on public.shipment_events from anon, authenticated;
grant select on public.shipment_events to authenticated;
grant all on public.shipment_events to service_role;

-- Início da compra da etiqueta: confere tudo e trava o pedido por 3 minutos.
create function public.label_begin(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
  v_cfg   public.shipping_config;
  v_ship  public.shipments;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    perform private.order_error('order_not_found');
  end if;
  if v_order.is_pickup or v_order.shipping_service_id is null or v_order.shipping_quote is null then
    perform private.order_error('label_not_applicable');
  end if;
  -- Só depois do pagamento confirmado: aprovado no Mercado Pago com o valor do pedido e sem pendência.
  if v_order.status not in ('aprovado', 'preparacao') or v_order.payment_issue is not null
     or not exists (select 1 from public.payments
                    where order_id = v_order.id and status = 'approved' and amount = v_order.total) then
    perform private.order_error('payment_not_confirmed');
  end if;

  select * into v_cfg from public.shipping_config where id;
  if v_cfg.origin_cep = '' or v_cfg.sender_name = '' or v_cfg.sender_phone = '' or v_cfg.sender_street = ''
     or v_cfg.sender_number = '' or v_cfg.sender_city = '' or v_cfg.sender_uf = ''
     or (v_cfg.sender_document = '' and v_cfg.sender_company_document = '') then
    perform private.order_error('sender_incomplete');
  end if;
  if not v_cfg.non_commercial and v_order.invoice_key is null then
    perform private.order_error('invoice_required');
  end if;

  select * into v_ship from public.shipments where order_id = v_order.id for update;
  if found then
    if v_ship.locked_until > now() then
      perform private.order_error('label_in_progress');
    end if;
    if v_ship.step = 'cancelado' then
      -- Etiqueta cancelada: pode comprar outra.
      update public.shipments set me_order_id = null, protocol = null, step = 'novo', status = null,
        tracking = null, tracking_url = null, paid_at = null, generated_at = null, posted_at = null,
        delivered_at = null, canceled_at = null, last_error = null
      where order_id = v_order.id;
    end if;
    update public.shipments set locked_until = now() + interval '3 minutes', last_error = null
    where order_id = v_order.id returning * into v_ship;
  else
    insert into public.shipments (order_id, service_id, locked_until)
    values (v_order.id, v_order.shipping_service_id, now() + interval '3 minutes')
    returning * into v_ship;
  end if;

  return jsonb_build_object(
    'shipment', to_jsonb(v_ship),
    'config', to_jsonb(v_cfg),
    'order', jsonb_build_object(
      'id', v_order.id, 'code', v_order.code, 'total', v_order.total, 'subtotal', v_order.subtotal,
      'contact_name', v_order.contact_name, 'contact_email', v_order.contact_email, 'contact_phone', v_order.contact_phone,
      'ship_cep', v_order.ship_cep, 'ship_street', v_order.ship_street, 'ship_number', v_order.ship_number,
      'ship_complement', v_order.ship_complement, 'ship_district', v_order.ship_district,
      'ship_city', v_order.ship_city, 'ship_uf', v_order.ship_uf, 'ship_document', v_order.ship_document,
      'invoice_key', v_order.invoice_key, 'quote', v_order.shipping_quote,
      'items', (select coalesce(jsonb_agg(jsonb_build_object('name', i.product_name, 'quantity', i.quantity,
                  'unit_price', i.unit_price) order by i.product_name), '[]'::jsonb)
                from public.order_items i where i.order_id = v_order.id)));
end;
$$;

-- Grava o avanço da compra. Etapa só anda para frente; me_order_id não é trocado.
create function public.label_update(p_order_id uuid, p_fields jsonb, p_release boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ship  public.shipments;
  v_order constant text[] := array['novo', 'carrinho', 'pago', 'gerado'];
  v_step  text := p_fields ->> 'step';
begin
  select * into v_ship from public.shipments where order_id = p_order_id for update;
  if not found then
    perform private.order_error('order_not_found');
  end if;
  if p_fields ? 'me_order_id' and v_ship.me_order_id is not null
     and v_ship.me_order_id <> p_fields ->> 'me_order_id' then
    perform private.order_error('label_conflict');
  end if;
  if v_step is not null and v_step <> 'cancelado'
     and array_position(v_order, v_step) < coalesce(array_position(v_order, v_ship.step), 0) then
    v_step := null;
  end if;
  update public.shipments set
    me_order_id     = coalesce(me_order_id, p_fields ->> 'me_order_id'),
    protocol        = coalesce(left(p_fields ->> 'protocol', 60), protocol),
    price           = coalesce((p_fields ->> 'price')::numeric(10, 2), price),
    insurance_value = coalesce((p_fields ->> 'insurance_value')::numeric(10, 2), insurance_value),
    step            = coalesce(v_step, step),
    status          = coalesce(left(p_fields ->> 'status', 30), status),
    paid_at         = coalesce(paid_at, (p_fields ->> 'paid_at')::timestamptz),
    generated_at    = coalesce(generated_at, (p_fields ->> 'generated_at')::timestamptz),
    canceled_at     = coalesce((p_fields ->> 'canceled_at')::timestamptz, canceled_at),
    last_error      = case when p_fields ? 'last_error' then left(p_fields ->> 'last_error', 500) else last_error end,
    locked_until    = case when p_release then null else locked_until end
  where order_id = p_order_id
  returning * into v_ship;
  return to_jsonb(v_ship);
end;
$$;

-- Status vindo do Melhor Envio (aviso ou consulta). Postado com rastreio → "Enviado";
-- entregue → "Entregue". Não mexe em pedido cancelado nem em retirada.
create function public.shipment_apply_status(p_me_order_id text, p_data jsonb, p_event text, p_source text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ship   public.shipments;
  v_order  public.orders;
  v_status text := left(lower(coalesce(p_data ->> 'status', '')), 30);
  v_track  text := nullif(btrim(coalesce(p_data ->> 'tracking', p_data ->> 'melhorenvio_tracking',
                                         p_data ->> 'self_tracking', '')), '');
  v_new    boolean;
  v_result text := 'registrado';
begin
  select * into v_ship from public.shipments where me_order_id = p_me_order_id for update;
  if not found then
    return jsonb_build_object('result', 'desconhecido');
  end if;

  insert into public.shipment_events (me_order_id, event, status, source)
  values (p_me_order_id, left(coalesce(p_event, 'status'), 40), nullif(v_status, ''), p_source)
  on conflict (me_order_id, event, status) do nothing;
  v_new := found;

  if v_track is not null and v_track !~ '^[A-Za-z0-9 .-]{4,60}$' then
    v_track := null;
  end if;

  update public.shipments set
    status       = coalesce(nullif(v_status, ''), status),
    tracking     = coalesce(v_track, tracking),
    tracking_url = coalesce(left(nullif(p_data ->> 'tracking_url', ''), 300), tracking_url),
    step         = case when v_status = 'canceled' then 'cancelado'
                        when v_status in ('generated', 'posted', 'delivered') and step in ('novo', 'carrinho', 'pago') then 'gerado'
                        when v_status = 'released' and step in ('novo', 'carrinho') then 'pago'
                        else step end,
    paid_at      = coalesce(paid_at, nullif(p_data ->> 'paid_at', '')::timestamptz),
    generated_at = coalesce(generated_at, nullif(p_data ->> 'generated_at', '')::timestamptz),
    posted_at    = coalesce(posted_at, nullif(p_data ->> 'posted_at', '')::timestamptz),
    delivered_at = coalesce(delivered_at, nullif(p_data ->> 'delivered_at', '')::timestamptz),
    canceled_at  = coalesce(canceled_at, nullif(p_data ->> 'canceled_at', '')::timestamptz)
  where order_id = v_ship.order_id
  returning * into v_ship;

  select * into v_order from public.orders where id = v_ship.order_id for update;
  if v_order.is_pickup or v_order.status = 'cancelado' then
    return jsonb_build_object('result', v_result, 'order', v_order.code, 'status', v_order.status);
  end if;

  if v_status in ('posted', 'delivered') and v_ship.tracking is not null
     and v_order.status in ('aprovado', 'preparacao') then
    update public.orders set tracking_code = v_ship.tracking, carrier = coalesce(shipping_company, carrier)
    where id = v_order.id;
    perform set_config('app.status_source', 'sistema', true);
    perform set_config('app.status_note', 'Postado na transportadora (Melhor Envio)', true);
    update public.orders set status = 'enviado' where id = v_order.id;
    v_result := 'enviado';
  end if;
  if v_status = 'delivered' and v_ship.tracking is not null then
    perform set_config('app.status_source', 'sistema', true);
    perform set_config('app.status_note', 'Entregue pela transportadora (Melhor Envio)', true);
    update public.orders set status = 'entregue' where id = v_order.id and status = 'enviado';
    if found then v_result := 'entregue'; end if;
  end if;

  select * into v_order from public.orders where id = v_ship.order_id;
  return jsonb_build_object('result', v_result, 'new_event', v_new, 'order', v_order.code, 'status', v_order.status);
end;
$$;

-- Etiquetas que ainda podem mudar de status (para a atualização periódica).
create function public.shipments_to_track(p_limit integer default 50)
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select s.me_order_id from public.shipments s join public.orders o on o.id = s.order_id
  where s.me_order_id is not null and s.step in ('pago', 'gerado')
    and coalesce(s.status, '') not in ('delivered', 'canceled', 'expired')
    and o.status <> 'cancelado'
  order by s.updated_at
  limit least(greatest(p_limit, 1), 100);
$$;

revoke all on function public.label_begin(uuid), public.label_update(uuid, jsonb, boolean),
  public.shipment_apply_status(text, jsonb, text, text), public.shipments_to_track(integer)
  from public, anon, authenticated;
grant execute on function public.label_begin(uuid), public.label_update(uuid, jsonb, boolean),
  public.shipment_apply_status(text, jsonb, text, text), public.shipments_to_track(integer)
  to service_role;

-- ── Acompanhar pedido: transportadora, prazo e rastreio ───────────────

create or replace function public.get_order_by_token(p_code text, p_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'code',           o.code,
    'status',         o.status,
    'payment_method', o.payment_method,
    'created_at',     o.created_at,
    'contact_name',   o.contact_name,
    'shipping_name',  o.shipping_name,
    'is_pickup',      o.is_pickup,
    'ship_city',      o.ship_city,
    'ship_uf',        o.ship_uf,
    'subtotal',       o.subtotal,
    'shipping_price', o.shipping_price,
    'total',          o.total,
    'shipping_company',      o.shipping_company,
    'shipping_delivery_min', o.shipping_delivery_min,
    'shipping_delivery_max', o.shipping_delivery_max,
    'tracking_code',  o.tracking_code,
    'carrier',        o.carrier,
    'tracking_url',   (select s.tracking_url from public.shipments s where s.order_id = o.id),
    'shipped_at',     o.shipped_at,
    'delivered_at',   o.delivered_at,
    'items', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'product_id', i.product_id,
        'name',       i.product_name,
        'unit_price', i.unit_price,
        'quantity',   i.quantity,
        'line_total', i.line_total
      ) order by i.product_name), '[]'::jsonb)
      from public.order_items i where i.order_id = o.id
    ),
    'history', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'status', h.to_status,
        'at',     h.created_at
      ) order by h.created_at, h.id), '[]'::jsonb)
      from public.order_status_history h where h.order_id = o.id
    )
  )
  from public.orders o
  where o.code = p_code
    and o.access_token = p_token;
$$;

revoke execute on function public.get_order_by_token(text, uuid) from public;
grant execute on function public.get_order_by_token(text, uuid) to anon, authenticated, service_role;
