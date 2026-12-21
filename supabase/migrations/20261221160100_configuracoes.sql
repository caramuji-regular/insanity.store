-- Etapa 1 · Configurações da loja e opções de frete fixas.

-- Uma linha só (id = true). Campos públicos: aparecem no site.
create table public.settings (
  id                  boolean primary key default true check (id),
  -- Venda de álcool começa desligada até o dono confirmar (Etapa 7).
  sells_alcohol       boolean not null default false,
  low_stock_threshold integer not null default 5 check (low_stock_threshold >= 0),
  -- Pedidos não pagos expiram depois deste prazo (Etapa 4).
  -- Boleto pode levar até 3 dias úteis para compensar: não use menos de 72 h se aceitar boleto.
  order_expiry_hours  integer not null default 72 check (order_expiry_hours between 1 and 720),
  whatsapp            text not null default '',
  contact_email       text not null default '',
  instagram_url       text not null default '',
  instagram_handle    text not null default '',
  website             text not null default '',
  stores_text         text not null default '',
  about               text not null default '',
  updated_at          timestamptz not null default now()
);

comment on table public.settings is 'Configurações da loja (linha única). Campos vazios = informação que o dono ainda precisa fornecer.';

create trigger settings_updated_at
  before update on public.settings
  for each row execute function public.set_updated_at();

-- Garante que a linha exista mesmo sem seed.
insert into public.settings (id) values (true);

-- Lido pelas regras de visibilidade de produtos.
create function public.alcohol_sales_enabled()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select sells_alcohol from public.settings where id), false);
$$;

revoke execute on function public.alcohol_sales_enabled() from public;
grant execute on function public.alcohol_sales_enabled() to anon, authenticated, service_role;

create table public.shipping_options (
  id                text primary key check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name              text not null check (length(btrim(name)) between 1 and 120),
  delivery_estimate text not null default '',
  price             numeric(10, 2) not null check (price >= 0),
  is_pickup         boolean not null default false,
  active            boolean not null default true,
  sort_order        integer not null default 0,
  is_demo           boolean not null default false,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create trigger shipping_options_updated_at
  before update on public.shipping_options
  for each row execute function public.set_updated_at();

-- RLS
alter table public.settings enable row level security;
alter table public.shipping_options enable row level security;

create policy "configurações são públicas"
  on public.settings for select
  to anon, authenticated
  using (true);

create policy "admin altera configurações"
  on public.settings for update
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "opções de frete ativas são públicas"
  on public.shipping_options for select
  to anon, authenticated
  using (active or (select public.is_admin()));

create policy "admin gerencia frete"
  on public.shipping_options for all
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

grant select on public.settings, public.shipping_options to anon, authenticated;
grant update on public.settings to authenticated;
grant insert, update, delete on public.shipping_options to authenticated;
grant all on public.settings, public.shipping_options to service_role;
