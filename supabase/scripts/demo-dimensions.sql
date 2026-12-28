-- Peso e medidas DE TESTE, só nos produtos de demonstração (is_demo), para testar o frete
-- do Melhor Envio no ambiente de testes (Sandbox). NÃO são medidas reais: os produtos de
-- verdade precisam de peso e medidas reais no cadastro (Painel → Produtos).
-- Os produtos de demonstração saem antes do lançamento (scripts/remove-demo.sql).
begin;

update public.products p set
  weight_grams = case g.group_id when 'bebidas' then 400 when 'salgados' then 180 else 120 end,
  length_cm    = case g.group_id when 'bebidas' then 7 when 'salgados' then 22 else 16 end,
  width_cm     = case g.group_id when 'bebidas' then 7 when 'salgados' then 15 else 9 end,
  height_cm    = case g.group_id when 'bebidas' then 13 when 'salgados' then 7 else 3 end
from public.categories g
where g.id = p.category_id
  and p.is_demo
  and p.weight_grams is null;

commit;
