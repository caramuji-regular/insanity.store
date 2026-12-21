# Etapas

| # | Etapa | Situação |
|---|---|---|
| 1 | Banco de dados e segurança | Pronta, aguardando aprovação |
| 2 | Camada de dados no front | Aguardando código-fonte da prévia |
| 3 | Autenticação | — |
| 4 | Checkout e pedido | — |
| 5 | Mercado Pago (Pix, cartão, boleto) e segurança do pagamento | — |
| 6 | Frete (peso e dimensões, Melhor Envio/Correios, ViaCEP) | — |
| 7 | Bebidas alcoólicas (se o dono confirmar) | — |
| 8 | Painel administrativo real | — |
| 9 | Produção (SEO, LGPD, política de privacidade, testes, deploy) | — |

## Onde entra cada pedido feito durante o projeto

| Pedido | Onde |
|---|---|
| **Peso no cadastro** | Banco: pronto na Etapa 1 (`weight_grams` e dimensões em cm por produto). Formulário do painel: Etapa 8. Passa a ser obrigatório para entrega na Etapa 6, porque o frete por CEP depende dele. |
| **Banco de dados** | Etapa 1. |
| **Formas de pagamento** | Pix, cartão e boleto já estão no banco (Etapa 1). Integração com o Mercado Pago Checkout Pro na Etapa 5. |
| **Segurança no pagamento** | Etapa 5: dados de cartão nunca passam pelo nosso servidor (ficam no Mercado Pago); preço recalculado no servidor (Etapa 4); webhook com assinatura verificada; Access Token só em variável de ambiente do servidor; status atualizado de forma idempotente. |
| **Política de privacidade** | Texto e página na Etapa 9. O banco já guarda a versão aceita e a data (Etapa 1). O texto final precisa ser revisado pelo advogado ou contador da loja. |
| **Segurança e LGPD** | Etapa 1: dados pessoais só visíveis ao próprio cliente e ao admin (RLS testado); aceite da política e consentimento de marketing separados; exclusão de conta apaga perfil e endereços. Etapa 9: banner de cookies, página "excluir minha conta" e política publicada. |

## Informações que dependem do dono

- CNPJ, razão social e endereço de envio (origem do frete) — Etapa 6
- Conta Mercado Pago (credenciais de teste e de produção) — Etapa 5
- WhatsApp, e-mail de atendimento e horários — `settings` (hoje vazios)
- Política de troca e devolução, prazos e regiões de entrega
- Se vende bebida alcoólica online — Etapa 7 (a venda começa desligada)
- Catálogo real: produtos, fotos, preços, estoque, peso e dimensões
- Prazo para pedido não pago expirar (hoje 72 h, por causa do boleto)
