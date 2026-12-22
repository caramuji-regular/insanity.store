-- Etapa 3 · Contas de clientes e acesso admin.
--
-- 1. Versão da política de privacidade configurável (vazia = texto oficial ainda não publicado).
-- 2. Consentimentos (privacidade e ofertas) gravados com a hora do servidor, nunca a do navegador.
-- 3. Funções que leem dados sem passar pelo RLS (security definer) saem do schema public,
--    que a API expõe, e vão para o schema private. As de public viram atalhos sem privilégio extra.

-- ── 1. Versão da política ────────────────────────────────────────────

alter table public.settings
  add column privacy_policy_version text not null default ''
    constraint settings_privacy_policy_version_format
    check (char_length(privacy_policy_version) <= 40 and privacy_policy_version ~ '^[A-Za-z0-9._ -]*$');

comment on column public.settings.privacy_policy_version is
  'Versão vigente da política de privacidade (ex.: 2027-01). Vazia: o cadastro não registra aceite.';

-- ── 2. Consentimentos ────────────────────────────────────────────────

-- Cadastro: o navegador só diz se a pessoa marcou as caixas. A versão vem das
-- configurações e a data é a do servidor.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_meta    jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_version text;
  v_privacy boolean;
  v_offers  boolean;
begin
  select nullif(privacy_policy_version, '') into v_version from public.settings where id;
  v_privacy := v_meta ->> 'privacy_accepted' = 'true' and v_version is not null;
  v_offers  := coalesce(v_meta ->> 'marketing_opt_in' = 'true', false);

  insert into public.customers (id, full_name, privacy_policy_version, privacy_accepted_at,
                                marketing_opt_in, marketing_opt_in_at)
  values (new.id,
          left(btrim(coalesce(v_meta ->> 'full_name', '')), 120),
          case when v_privacy then v_version end,
          case when v_privacy then now() end,
          v_offers,
          case when v_offers then now() end)
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;

-- Atualização do perfil: datas de consentimento são do servidor e a versão aceita
-- tem de ser a vigente.
create function public.customers_consent_guard()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_version text;
begin
  if new.marketing_opt_in is distinct from old.marketing_opt_in then
    new.marketing_opt_in_at := now();
  else
    new.marketing_opt_in_at := old.marketing_opt_in_at;
  end if;

  if new.privacy_policy_version is distinct from old.privacy_policy_version then
    select nullif(privacy_policy_version, '') into v_version from public.settings where id;
    if new.privacy_policy_version is null or new.privacy_policy_version is distinct from v_version then
      raise exception 'versão da política de privacidade inválida' using errcode = '22023';
    end if;
    new.privacy_accepted_at := now();
  else
    new.privacy_accepted_at := old.privacy_accepted_at;
  end if;
  return new;
end;
$$;

revoke all on function public.customers_consent_guard() from public, anon, authenticated;

create trigger customers_consent_guard
  before update on public.customers
  for each row execute function public.customers_consent_guard();

-- As datas são preenchidas pelo servidor: o cliente não grava direto.
revoke update (privacy_accepted_at, marketing_opt_in_at) on public.customers from authenticated;

-- ── 3. Funções privilegiadas fora da API ─────────────────────────────

create schema if not exists private;
revoke all on schema private from public;
-- As regras de acesso (RLS) rodam com o papel de quem consulta: ele precisa enxergar o schema.
grant usage on schema private to anon, authenticated, service_role;
alter default privileges in schema private revoke all on functions from public;

create function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select auth.jwt() ->> 'aal'), '') = 'aal2'
     and exists (
       select 1
       from public.user_roles
       where user_id = (select auth.uid())
         and role = 'admin'
     );
$$;

create function private.alcohol_sales_enabled()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select sells_alcohol from public.settings where id), false);
$$;

create function private.category_is_adult(p_category_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select is_adult from public.categories where id = p_category_id), false);
$$;

revoke all on function private.is_admin(), private.alcohol_sales_enabled(), private.category_is_adult(text) from public;
grant execute on function private.is_admin(), private.alcohol_sales_enabled(), private.category_is_adult(text)
  to anon, authenticated, service_role;

-- Mesmos nomes em public (usados pelas regras e pelo site), agora sem privilégio próprio.
create or replace function public.is_admin()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$ select private.is_admin(); $$;

create or replace function public.alcohol_sales_enabled()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$ select private.alcohol_sales_enabled(); $$;

create or replace function public.category_is_adult(p_category_id text)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$ select private.category_is_adult(p_category_id); $$;
