# Etapa 2 · Site ligado ao banco

## O que mudou

| Antes (prévia) | Agora |
|---|---|
| Produtos, preços e estoque no `localStorage` (`src/data/seed.js`) | Lidos do Supabase; os dados de demonstração estão no banco (`is_demo`) |
| Busca e filtros em memória | Busca, filtros, ordenação e paginação no banco |
| Endereços com `#` (`/#/produtos`) | Endereços limpos (`/produtos`), com `vercel.json` |
| Vite 5 e React Router 6 (falhas no `npm audit`) | Vite 8 e React Router 7.18.8, 0 vulnerabilidades |
| Carrinho guardava e confiava no preço do navegador | Carrinho guarda só id e quantidade; preço e estoque vêm do banco |
| "Registrar pedido" gravava no navegador | Desativado até a Etapa 4 (nada é gravado, nenhuma cobrança) |
| Painel admin gravava no navegador | Mostra aviso até o login seguro (Etapa 3) |

O visual, as rotas e os componentes continuam os mesmos.

## Como funciona

- `src/lib/supabase.js`: cliente com a URL e a chave **publicável**. As regras de acesso
  (RLS) decidem o que cada visitante vê.
- `src/services/repository.js`: todas as consultas. Devolve o mesmo formato que as telas
  já usavam (`product.id` é o slug, `promoPrice`, `weight` etc.). Lê só as colunas usadas.
- Cache em memória de 60 s por consulta. Carrinho e checkout sempre consultam de novo.
- `StoreContext`: carrega uma vez a estrutura da loja (grupos, categorias, países,
  configurações, opções de entrega). Sem ela, mostra "Carregando a loja…" ou erro com
  "Tentar de novo". Produtos não ficam todos na memória: cada página busca o que mostra.
- Erros: mensagem simples para a pessoa, detalhe técnico no console. A biblioteca do
  Supabase tenta de novo sozinha até 3 vezes (cerca de 7 s) antes do erro aparecer.

### Banco (migrations desta etapa)

- `20261222120000_busca_catalogo.sql`: colunas calculadas `search_text` (nome + marca sem
  acento), `final_price` (com promoção) e `in_stock`, com índices.
- `20261222120100_contagem_catalogo.sql`: função `catalog_facets()` (security invoker:
  respeita o RLS) com a contagem por categoria e país.

### Fotos

Produtos de demonstração usam as fotos que já vêm no site (`src/assets/products`), então
a loja aparece completa mesmo antes de enviar as fotos ao Storage. Fotos novas, cadastradas
pelo painel (Etapa 8), vêm do bucket `product-images`.

## Testes

- Banco: `npm run test:db` (inclui `tests/db/etapa2.test.sql`).
- Site, no navegador contra o projeto real: catálogo (26 produtos visíveis, 24 por página e
  "Mostrar mais"), busca "jamon" → Pringles Sabor Jamón, busca por país, +18 oculto na busca
  e no link direto, filtros de preço e disponibilidade, ordenação, relacionados, países,
  carrinho com quantidade adulterada (999 → corrigida para o estoque; produto inexistente e
  +18 removidos), queda de conexão (erro + "Tentar de novo" recupera), painel com aviso.
- `npm audit`: 0 vulnerabilidades. O build não contém a chave `service_role`.

## Observações

- A venda de álcool está **desligada** no banco (Etapa 7). Por isso o site mostra 26
  produtos, e não os 31 da prévia, que tinha a venda ligada.
- `build:single` gera a prévia em arquivo único. Desde o commit f0d2e13, o build tira
  uma cópia do catálogo público (`scripts/snapshot.mjs` → `src/data/snapshot.json`, fora
  do Git) e a prévia navega pelo catálogo sem internet. Login, pedido e painel continuam
  precisando de internet. O site normal (`npm run build`) não usa essa cópia.
