-- Etapa 1 · Pedidos, itens e histórico de status.
--
-- Clientes e visitantes NÃO gravam pedidos direto no banco: a criação passa pela
-- Edge Function create-order (Etapa 4), que recalcula preços no servidor.
-- Aqui o cliente só lê os próprios pedidos; quem comprou sem conta acompanha
-- pelo código + access_token (função get_order_by_token).

create sequence public.order_number_seq start with 1043; -- 1037–1042 são os pedidos da prévia

create table public.orders (
  id                 uuid primary key default gen_random_uuid(),
  code               text not null unique default ('IS-' || nextval('public.order_number_seq')),
  -- Nulo para compra sem conta (e quando o cliente exclui a conta).
  customer_id        uuid references public.customers (id) on delete set null,
  -- Segredo do link de acompanhamento para quem comprou sem conta.
  access_token       uuid not null default gen_random_uuid(),
  status             public.order_status not null default 'aguardando',
  payment_method     public.payment_method not null,

  -- Cópia dos dados no momento da compra.
  contact_name       text not null check (length(btrim(contact_name)) > 0),
  contact_email      text not null check (contact_email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  contact_phone      text not null check (length(btrim(contact_phone)) > 0),

  shipping_option_id text references public.shipping_options (id) on update cascade on delete set null,
  shipping_name      text not null check (length(btrim(shipping_name)) > 0),
  is_pickup          boolean not null default false,
  ship_cep           char(8) check (ship_cep ~ '^[0-9]{8}$'),
  ship_street        text,
  ship_number        text,
  ship_complement    text not null default '',
  ship_district      text not null default '',
  ship_city          text,
  ship_uf            char(2) check (ship_uf in (
    'AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA',
    'PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO')),
  constraint orders_delivery_needs_address check (
    is_pickup or (
      ship_cep is not null and ship_uf is not null
      and length(btrim(coalesce(ship_street, ''))) > 0
      and length(btrim(coalesce(ship_number, ''))) > 0
      and length(btrim(coalesce(ship_city, ''))) > 0
    )
  ),

  subtotal           numeric(10, 2) not null check (subtotal > 0),
  shipping_price     numeric(10, 2) not null default 0 check (shipping_price >= 0),
  total              numeric(10, 2) not null,
  constraint orders_total_matches check (total = subtotal + shipping_price),

  -- Confirmação de maioridade para itens +18 (Etapa 7).
  birth_date         date,
  age_confirmed_at   timestamptz,

  -- LGPD: política de privacidade aceita no checkout (vale também para quem compra sem conta).
  privacy_policy_version text,
  privacy_accepted_at    timestamptz,
  constraint orders_privacy_consent_pair check ((privacy_policy_version is null) = (privacy_accepted_at is null)),

  -- Evita pedido duplicado quando o cliente clica duas vezes (Etapa 4).
  idempotency_key    text unique check (idempotency_key is null or length(idempotency_key) between 8 and 200),
  -- Pedido não pago expira e devolve o estoque (Etapa 4).
  expires_at         timestamptz,

  is_demo            boolean not null default false,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create index orders_customer_created_idx on public.orders (customer_id, created_at desc);
create index orders_status_created_idx on public.orders (status, created_at desc);
create index orders_shipping_option_idx on public.orders (shipping_option_id);
create index orders_expiring_idx on public.orders (expires_at) where status = 'aguardando';

create trigger orders_updated_at
  before update on public.orders
  for each row execute function public.set_updated_at();

create table public.order_items (
  id           uuid primary key default gen_random_uuid(),
  order_id     uuid not null references public.orders (id) on delete cascade,
  -- Nulo se o produto for excluído depois; o nome e o preço ficam guardados.
  product_id   uuid references public.products (id) on delete set null,
  product_name text not null check (length(btrim(product_name)) > 0),
  unit_price   numeric(10, 2) not null check (unit_price > 0),
  quantity     integer not null check (quantity between 1 and 999),
  line_total   numeric(10, 2) generated always as (unit_price * quantity) stored,
  constraint order_items_one_line_per_product unique (order_id, product_id)
);

create index order_items_product_id_idx on public.order_items (product_id);

create table public.order_status_history (
  id          bigint generated always as identity primary key,
  order_id    uuid not null references public.orders (id) on delete cascade,
  from_status public.order_status,
  to_status   public.order_status not null,
  source      public.status_source not null,
  changed_by  uuid references auth.users (id) on delete set null,
  note        text,
  created_at  timestamptz not null default now()
);

create index order_status_history_order_idx on public.order_status_history (order_id, created_at);
create index order_status_history_changed_by_idx on public.order_status_history (changed_by);

-- Subtotal do pedido = soma dos itens. Conferido no fim da transação,
-- para que pedido e itens possam ser gravados em qualquer ordem.
create function public.check_order_totals()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order_id uuid;
  v_subtotal numeric(10, 2);
  v_items    numeric(10, 2);
begin
  if tg_table_name = 'orders' then
    v_order_id := new.id;
  else
    v_order_id := coalesce(new.order_id, old.order_id);
  end if;

  select subtotal into v_subtotal from public.orders where id = v_order_id;
  if not found then
    return null; -- pedido excluído
  end if;

  select coalesce(sum(line_total), 0) into v_items
  from public.order_items where order_id = v_order_id;

  if v_items <> v_subtotal then
    raise exception 'Pedido %: subtotal % difere da soma dos itens %', v_order_id, v_subtotal, v_items
      using errcode = 'check_violation';
  end if;
  return null;
end;
$$;

revoke execute on function public.check_order_totals() from public, anon, authenticated;

create constraint trigger orders_totals_check
  after insert or update of subtotal on public.orders
  deferrable initially deferred
  for each row execute function public.check_order_totals();

create constraint trigger order_items_totals_check
  after insert or update or delete on public.order_items
  deferrable initially deferred
  for each row execute function public.check_order_totals();

-- Histórico automático de status. A origem pode ser informada por quem altera:
--   select set_config('app.status_source', 'webhook', true);
--   select set_config('app.status_note', 'Pagamento 123 aprovado', true);
-- Sem isso: 'admin' quando um admin altera, senão 'sistema'.
create function public.log_order_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_source text := nullif(current_setting('app.status_source', true), '');
begin
  if tg_op = 'UPDATE' and new.status is not distinct from old.status then
    return null;
  end if;

  insert into public.order_status_history (order_id, from_status, to_status, source, changed_by, note, created_at)
  values (
    new.id,
    case when tg_op = 'UPDATE' then old.status end,
    new.status,
    coalesce(v_source::public.status_source,
             case when public.is_admin() then 'admin' else 'sistema' end::public.status_source),
    auth.uid(),
    nullif(current_setting('app.status_note', true), ''),
    case when tg_op = 'INSERT' then new.created_at else now() end
  );
  return null;
end;
$$;

revoke execute on function public.log_order_status() from public, anon, authenticated;

create trigger orders_status_history
  after insert or update of status on public.orders
  for each row execute function public.log_order_status();

-- Unidades vendidas por produto = soma das quantidades em pedidos pagos.
create function public.refresh_units_sold(p_product_ids uuid[])
returns void
language sql
security definer
set search_path = ''
as $$
  update public.products p
  set units_sold = coalesce((
    select sum(oi.quantity)
    from public.order_items oi
    join public.orders o on o.id = oi.order_id
    where oi.product_id = p.id
      and o.status in ('aprovado', 'preparacao', 'enviado', 'entregue')
  ), 0)
  where p.id = any (p_product_ids);
$$;

revoke execute on function public.refresh_units_sold(uuid[]) from public, anon, authenticated;

create function public.units_sold_on_order_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.refresh_units_sold(array(
    select product_id from public.order_items
    where order_id = new.id and product_id is not null
  ));
  return null;
end;
$$;

create function public.units_sold_on_item_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.refresh_units_sold(array_remove(array[
    case when tg_op <> 'INSERT' then old.product_id end,
    case when tg_op <> 'DELETE' then new.product_id end
  ], null));
  return null;
end;
$$;

revoke execute on function public.units_sold_on_order_change() from public, anon, authenticated;
revoke execute on function public.units_sold_on_item_change() from public, anon, authenticated;

create trigger orders_units_sold
  after update of status on public.orders
  for each row
  when (old.status is distinct from new.status)
  execute function public.units_sold_on_order_change();

create trigger order_items_units_sold
  after insert or update or delete on public.order_items
  for each row execute function public.units_sold_on_item_change();

-- Acompanhamento de pedido sem conta: código + token do link.
create function public.get_order_by_token(p_code text, p_token uuid)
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

-- RLS
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_status_history enable row level security;

create policy "cliente lê os próprios pedidos" on public.orders
  for select to authenticated
  using (customer_id = (select auth.uid()) or (select public.is_admin()));

create policy "admin gerencia pedidos" on public.orders
  for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- As subconsultas em orders já aplicam a regra acima.
create policy "cliente lê itens dos próprios pedidos" on public.order_items
  for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id));

create policy "admin gerencia itens" on public.order_items
  for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "cliente lê histórico dos próprios pedidos" on public.order_status_history
  for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id));

create policy "admin gerencia histórico" on public.order_status_history
  for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

grant select, insert, update, delete on public.orders, public.order_items to authenticated;
grant select, insert on public.order_status_history to authenticated;
grant all on public.orders, public.order_items, public.order_status_history to service_role;
grant usage on sequence public.order_number_seq to authenticated, service_role;
