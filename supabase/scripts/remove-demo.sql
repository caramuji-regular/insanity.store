-- Apaga os dados de demonstração antes de abrir a loja ao público (Etapa 9).
-- Mantém categorias, países, configurações e a retirada nas lojas.
-- As fotos de demonstração no Storage saem com: npm run seed:images -- --remove

begin;

delete from public.orders where is_demo;           -- itens e histórico vão junto
delete from public.products where is_demo;         -- fotos (registros) vão junto
delete from public.shipping_options where is_demo; -- entregas padrão e expressa da prévia

commit;
