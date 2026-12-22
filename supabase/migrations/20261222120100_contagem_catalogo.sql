-- Etapa 2 · Contagem de produtos por categoria e por país (filtros do catálogo e vitrine de países).
--
-- security invoker: roda com a permissão de quem chama, então o RLS vale normalmente
-- e só entram na conta os produtos que aquela pessoa pode ver.

create function public.catalog_facets()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'byCategory', coalesce((
      select jsonb_object_agg(category_id, n)
      from (select category_id, count(*) as n from public.products group by category_id) c
    ), '{}'::jsonb),
    'byCountry', coalesce((
      select jsonb_object_agg(country_id, n)
      from (select country_id, count(*) as n from public.products group by country_id) p
    ), '{}'::jsonb),
    'total', (select count(*) from public.products)
  );
$$;

revoke all on function public.catalog_facets() from public;
grant execute on function public.catalog_facets() to anon, authenticated, service_role;
