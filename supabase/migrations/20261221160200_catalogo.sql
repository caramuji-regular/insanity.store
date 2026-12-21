-- Etapa 1 · Catálogo: grupos, categorias, países, produtos e fotos.

create table public.category_groups (
  id         text primary key check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name       text not null check (length(btrim(name)) between 1 and 80),
  sort_order integer not null default 0
);

create table public.categories (
  id         text primary key check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name       text not null check (length(btrim(name)) between 1 and 80),
  group_id   text not null references public.category_groups (id) on update cascade,
  -- Categoria só para maiores de 18 (ex.: bebidas alcoólicas).
  is_adult   boolean not null default false,
  sort_order integer not null default 0
);

create index categories_group_id_idx on public.categories (group_id);

create table public.countries (
  id         text primary key check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name       text not null check (length(btrim(name)) between 1 and 80),
  -- Código ISO 3166-1 alfa-2 em minúsculas, usado para a bandeira.
  flag_code  char(2) not null check (flag_code ~ '^[a-z]{2}$'),
  featured   boolean not null default false,
  sort_order integer not null default 0
);

create table public.products (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name         text not null check (length(btrim(name)) between 1 and 200),
  brand        text not null default '',
  description  text not null default '',
  country_id   text not null references public.countries (id) on update cascade,
  category_id  text not null references public.categories (id) on update cascade,
  price        numeric(10, 2) not null check (price > 0),
  promo_price  numeric(10, 2) check (promo_price is null or (promo_price > 0 and promo_price < price)),
  stock        integer not null default 0 check (stock >= 0),
  -- Texto exibido na loja ("165 g", "355 ml", "6 itens").
  size_label   text not null default '',
  -- Peso e dimensões para cálculo de frete (obrigatórios a partir da Etapa 6).
  weight_grams integer check (weight_grams > 0),
  length_cm    numeric(6, 1) check (length_cm > 0),
  width_cm     numeric(6, 1) check (width_cm > 0),
  height_cm    numeric(6, 1) check (height_cm > 0),
  -- Produto +18 mesmo fora de uma categoria +18 (ex.: edição limitada de whisky).
  is_adult     boolean not null default false,
  is_new       boolean not null default false,
  featured     boolean not null default false,
  active       boolean not null default true,
  -- Embalagem ilustrada da prévia quando não há foto: {"bg": "#hex", "fg": "#hex", "label": "TEXTO"}.
  pack_style   jsonb check (pack_style is null or jsonb_typeof(pack_style) = 'object'),
  -- Unidades vendidas em pedidos pagos. Mantido por gatilho a partir dos pedidos (não editar à mão).
  units_sold   integer not null default 0 check (units_sold >= 0),
  is_demo      boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index products_category_id_idx on public.products (category_id);
create index products_country_id_idx on public.products (country_id);
create index products_active_created_idx on public.products (active, created_at desc);
-- Busca por nome e marca (Etapa 2).
create index products_search_idx on public.products
  using gin ((name || ' ' || brand) extensions.gin_trgm_ops);

create trigger products_updated_at
  before update on public.products
  for each row execute function public.set_updated_at();

create table public.product_images (
  id           uuid primary key default gen_random_uuid(),
  product_id   uuid not null references public.products (id) on delete cascade,
  -- Caminho dentro do bucket product-images.
  storage_path text not null check (length(storage_path) > 0),
  alt          text not null default '',
  sort_order   integer not null default 0,
  created_at   timestamptz not null default now()
);

create index product_images_product_id_idx on public.product_images (product_id, sort_order);

-- Produto +18 pela própria marcação ou pela categoria.
create function public.category_is_adult(p_category_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select is_adult from public.categories where id = p_category_id), false);
$$;

revoke execute on function public.category_is_adult(text) from public;
grant execute on function public.category_is_adult(text) to anon, authenticated, service_role;

-- RLS
alter table public.category_groups enable row level security;
alter table public.categories enable row level security;
alter table public.countries enable row level security;
alter table public.products enable row level security;
alter table public.product_images enable row level security;

create policy "grupos são públicos" on public.category_groups
  for select to anon, authenticated using (true);
create policy "categorias são públicas" on public.categories
  for select to anon, authenticated using (true);
create policy "países são públicos" on public.countries
  for select to anon, authenticated using (true);

-- Público vê só produtos ativos; os +18 somem quando a venda de álcool está desligada.
create policy "produtos ativos são públicos" on public.products
  for select to anon, authenticated
  using (
    active
    and (
      (select public.alcohol_sales_enabled())
      or not (is_adult or public.category_is_adult(category_id))
    )
  );

-- A subconsulta em products já aplica a regra acima: foto de produto oculto fica oculta.
create policy "fotos de produtos visíveis são públicas" on public.product_images
  for select to anon, authenticated
  using (exists (select 1 from public.products p where p.id = product_id));

create policy "admin gerencia grupos" on public.category_groups
  for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "admin gerencia categorias" on public.categories
  for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "admin gerencia países" on public.countries
  for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "admin gerencia produtos" on public.products
  for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "admin gerencia fotos" on public.product_images
  for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

grant select on public.category_groups, public.categories, public.countries,
  public.products, public.product_images to anon, authenticated;
grant insert, update, delete on public.category_groups, public.categories, public.countries,
  public.products, public.product_images to authenticated;
grant all on public.category_groups, public.categories, public.countries,
  public.products, public.product_images to service_role;
