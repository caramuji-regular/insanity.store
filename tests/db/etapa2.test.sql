-- Testes da Etapa 2: colunas de busca e filtros do catálogo.

select tests.ok((select search_text from public.products where slug = 'pringles-jamon') = 'pringles sabor jamon pringles',
  'busca: texto em minúsculas e sem acento');
select tests.ok((select count(*) from public.products where search_text like '%jagermeister%') = 1,
  'busca: "jagermeister" encontra Jägermeister');
select tests.ok((select final_price from public.products where slug = 'lays-pepino') = 24.90,
  'preço final usa a promoção');
select tests.ok((select final_price from public.products where slug = 'pringles-jamon') = 39.90,
  'preço final sem promoção = preço');
select tests.ok(not (select in_stock from public.products where slug = 'honey-butter-chip'),
  'sem estoque: in_stock falso');

begin;
update public.products set promo_price = 20, stock = 0 where slug = 'pringles-jamon';
select tests.ok((select final_price = 20 and not in_stock from public.products where slug = 'pringles-jamon'),
  'colunas calculadas acompanham preço e estoque');
update public.products set name = 'Ração Ñandú Çedilha' where slug = 'pringles-jamon';
select tests.ok((select search_text from public.products where slug = 'pringles-jamon') = 'racao nandu cedilha pringles',
  'busca acompanha a troca de nome');
rollback;

begin;
select tests.throws($$update public.products set final_price = 1 where slug = 'pocky-morango'$$, '428C9',
  'preço final não pode ser gravado à mão');
rollback;

-- Visitante: lê as colunas novas e a regra do +18 continua valendo.
begin;
select tests.as_anon();
select tests.ok((select count(*) from public.products where search_text like '%amarula%') = 0,
  'visitante: busca não revela produto +18 com a venda de álcool desligada');
select tests.ok((select count(*) from public.products where in_stock and final_price between 10 and 20) > 0,
  'visitante: filtra por preço final e disponibilidade');
select tests.as_superuser();
rollback;

-- Contagem por categoria e país respeita o que cada um pode ver.
begin;
select tests.as_anon();
select tests.ok((public.catalog_facets() ->> 'total')::int = 26, 'contagem: visitante conta 26 produtos (sem os +18)');
select tests.ok((public.catalog_facets() -> 'byCategory' ->> 'alcoolicas') is null, 'contagem: categoria +18 some para o visitante');
select tests.ok((public.catalog_facets() -> 'byCountry' ->> 'japao')::int = 5, 'contagem: 5 produtos do Japão');
select tests.as_superuser();
update public.settings set sells_alcohol = true;
select tests.as_anon();
select tests.ok((public.catalog_facets() ->> 'total')::int = 31, 'contagem: com a venda de álcool ligada, os +18 entram');
select tests.as_superuser();
rollback;
