-- Etapa 1 · Base: extensões, tipos, funções utilitárias e papéis de acesso.

create extension if not exists pg_trgm with schema extensions;

-- Status do pedido, na ordem do fluxo normal.
create type public.order_status as enum (
  'aguardando', 'aprovado', 'preparacao', 'enviado', 'entregue', 'cancelado'
);

create type public.payment_method as enum ('pix', 'cartao', 'boleto');

create type public.app_role as enum ('admin');

-- Quem provocou uma mudança de status (gravado no histórico).
create type public.status_source as enum ('cliente', 'admin', 'webhook', 'sistema');

-- Mantém updated_at em dia.
create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Papéis de acesso. Só admin (ou o service role) altera.
create table public.user_roles (
  user_id    uuid not null references auth.users (id) on delete cascade,
  role       public.app_role not null,
  created_at timestamptz not null default now(),
  primary key (user_id, role)
);

comment on table public.user_roles is 'Papéis de acesso. O primeiro admin é criado por SQL (ver README).';

-- Verdadeiro quando o usuário logado tem o papel admin.
-- security definer: lê user_roles sem passar pelo RLS da própria tabela.
create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles
    where user_id = (select auth.uid())
      and role = 'admin'
  );
$$;

revoke execute on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated, service_role;

alter table public.user_roles enable row level security;

create policy "usuário lê os próprios papéis"
  on public.user_roles for select
  to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

create policy "admin gerencia papéis"
  on public.user_roles for all
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

grant select, insert, update, delete on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
