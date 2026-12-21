-- Etapa 1 · Clientes (perfil ligado ao Supabase Auth) e endereços.

create table public.customers (
  id         uuid primary key references auth.users (id) on delete cascade,
  full_name  text not null default '',
  phone      text not null default '',
  birth_date date check (birth_date is null or birth_date >= date '1900-01-01'),
  -- LGPD: versão da política de privacidade aceita e quando.
  privacy_policy_version text,
  privacy_accepted_at    timestamptz,
  constraint customers_privacy_consent_pair check ((privacy_policy_version is null) = (privacy_accepted_at is null)),
  -- LGPD: consentimento separado e opcional para receber ofertas.
  marketing_opt_in       boolean not null default false,
  marketing_opt_in_at    timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.customers is 'Perfil do cliente. O e-mail fica em auth.users. Criado automaticamente no cadastro.';

create trigger customers_updated_at
  before update on public.customers
  for each row execute function public.set_updated_at();

-- Cria o perfil quando alguém se cadastra no Auth.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.customers (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create table public.addresses (
  id             uuid primary key default gen_random_uuid(),
  customer_id    uuid not null references public.customers (id) on delete cascade,
  label          text not null default '',
  recipient_name text not null default '',
  cep            char(8) not null check (cep ~ '^[0-9]{8}$'),
  street         text not null check (length(btrim(street)) > 0),
  number         text not null check (length(btrim(number)) > 0),
  complement     text not null default '',
  district       text not null default '',
  city           text not null check (length(btrim(city)) > 0),
  uf             char(2) not null check (uf in (
    'AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA',
    'PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO')),
  is_default     boolean not null default false,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index addresses_customer_id_idx on public.addresses (customer_id);
-- No máximo um endereço padrão por cliente.
create unique index addresses_one_default_idx on public.addresses (customer_id) where is_default;

create trigger addresses_updated_at
  before update on public.addresses
  for each row execute function public.set_updated_at();

-- RLS
alter table public.customers enable row level security;
alter table public.addresses enable row level security;

create policy "cliente lê o próprio perfil" on public.customers
  for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));

create policy "cliente atualiza o próprio perfil" on public.customers
  for update to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()))
  with check (id = (select auth.uid()) or (select public.is_admin()));

create policy "admin remove perfis" on public.customers
  for delete to authenticated
  using ((select public.is_admin()));

create policy "cliente gerencia os próprios endereços" on public.addresses
  for all to authenticated
  using (customer_id = (select auth.uid()) or (select public.is_admin()))
  with check (customer_id = (select auth.uid()) or (select public.is_admin()));

grant select, update, delete on public.customers to authenticated;
grant select, insert, update, delete on public.addresses to authenticated;
grant all on public.customers, public.addresses to service_role;
