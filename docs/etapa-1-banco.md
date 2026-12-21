# Etapa 1 — Banco de dados e segurança

## Tabelas

| Tabela | Para quê |
|---|---|
| `category_groups`, `categories`, `countries` | Estrutura do catálogo (ids iguais aos da prévia: `doces`, `chocolates`, `japao`…) |
| `products` | Produto: slug, preço, promoção, estoque, texto de tamanho, peso/dimensões, +18, vendidos |
| `product_images` | Fotos (caminho no bucket `product-images`) |
| `customers` | Perfil ligado ao Supabase Auth, criado automaticamente no cadastro |
| `addresses` | Endereços do cliente (um padrão por cliente) |
| `user_roles` | Papel `admin` |
| `orders` | Pedido, com cópia do contato, endereço, frete e valores no momento da compra |
| `order_items` | Itens com cópia do nome e do preço |
| `order_status_history` | Toda mudança de status, com origem (admin, webhook, sistema) e autor |
| `settings` | Configurações da loja (linha única) |
| `shipping_options` | Retirada nas lojas e entregas fixas |

## Regras garantidas pelo banco

- Preço `> 0`, promoção `< preço`, estoque `>= 0`, quantidade entre 1 e 999.
- Status do pedido só com os 6 valores: aguardando, aprovado, preparacao, enviado, entregue, cancelado.
- `total = subtotal + frete`, e o subtotal precisa bater com a soma dos itens (conferido no fim da transação).
- Entrega (não retirada) exige endereço completo; CEP com 8 dígitos; UF válida.
- Aceite da política de privacidade sempre com versão e data juntas.
- Categoria com produtos não pode ser apagada.

## Quem pode o quê (RLS)

| | Visitante | Cliente | Admin |
|---|---|---|---|
| Catálogo, frete, configurações | lê | lê | tudo |
| Produtos e fotos | só ativos; +18 somem com a venda de álcool desligada | igual | tudo |
| Perfil e endereços | — | só os próprios | tudo |
| Pedidos, itens, histórico | — | **só lê** os próprios | tudo |
| Fotos no Storage | baixa pela URL pública | igual | envia, troca, apaga |

Admin = papel `admin` **e** sessão com verificação em duas etapas (MFA).

Ninguém além do servidor cria pedido: a Edge Function `create-order` (Etapa 4) recalcula
preços. Quem compra sem conta acompanha o pedido por `get_order_by_token(código, token)`.

## Decisões tomadas nesta etapa

- **Compra sem conta** permitida (aprovado pelo dono): `orders.customer_id` pode ser nulo.
- **Venda de álcool começa desligada** até o dono confirmar (Etapa 7). Os 5 produtos +18
  da demonstração ficam ocultos para o público.
- **"Mais vendidos"** vem de `products.units_sold`, recalculado por gatilho a partir de
  pedidos pagos (aprovado, preparação, enviado, entregue). Os números de vendidos da prévia
  eram fictícios e não foram copiados.
- **Pedido expira em 72 h** por padrão (configurável): boleto leva até 3 dias úteis.
- **Peso**: o texto da prévia ("165 g", "355 ml") virou `size_label`, que é o que aparece na
  loja. O peso para frete (`weight_grams`) fica vazio até o dono cadastrar o peso real com
  embalagem — não foi inventado.
- **Entregas padrão e expressa** da prévia estão marcadas como demonstração (valores fictícios).
- Exclusão de conta apaga perfil e endereços; os pedidos ficam (registro de venda), sem vínculo.

## Testes

`npm run test:db` — 96 verificações (inclui os testes da [auditoria de segurança](seguranca.md)): dados do seed, regras de dados, permissões de visitante,
cliente e admin, histórico de status, vendidos, acompanhamento sem conta, Storage e exclusão
de conta.
