-- Etapa 2 · Busca e filtros do catálogo feitos no banco.
--
-- Colunas calculadas pelo próprio banco (não podem ser gravadas por ninguém):
--   search_text: nome + marca em minúsculas e sem acento ("jamon" encontra "Jamón")
--   final_price: preço com a promoção aplicada (filtro de faixa de preço e ordenação)
--   in_stock:    tem estoque (filtro "somente disponíveis" e ordem de relevância)

alter table public.products
  add column search_text text generated always as (
    lower(translate(
      name || ' ' || brand,
      'ÁÀÂÃÄÅáàâãäåÉÈÊËéèêëÍÌÎÏíìîïÓÒÔÕÖØóòôõöøÚÙÛÜúùûüÇçÑñÝýÿ',
      'AAAAAAaaaaaaEEEEeeeeIIIIiiiiOOOOOOooooooUUUUuuuuCcNnYyy'
    ))
  ) stored,
  add column final_price numeric(10, 2) generated always as (coalesce(promo_price, price)) stored,
  add column in_stock boolean generated always as (stock > 0) stored;

-- A busca usa a coluna nova; o índice antigo (nome + marca com acento) sai.
drop index public.products_search_idx;
create index products_search_text_idx on public.products
  using gin (search_text extensions.gin_trgm_ops);

-- Ordenações do catálogo: relevância, preço, novidades e mais vendidos.
create index products_relevance_idx on public.products (featured desc, in_stock desc, units_sold desc);
create index products_final_price_idx on public.products (final_price);
