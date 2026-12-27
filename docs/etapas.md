# Etapas

| # | Etapa | Situação |
|---|---|---|
| 1 | Banco de dados e segurança | Aprovada; aplicada no Supabase (projeto `insanity-store`, São Paulo) ([detalhes](etapa-1-banco.md)) |
| 2 | Camada de dados no front | Aprovada ([detalhes](etapa-2-front.md)) |
| 3 | Autenticação (clientes, Minha conta, painel com MFA) | Aprovada ([detalhes](etapa-3-contas.md)) |
| 4 | Checkout e pedido | Aprovada ([detalhes](etapa-4-pedidos.md)) |
| 5 | Mercado Pago (Pix, cartão, boleto) e segurança do pagamento | Pausada: código pronto e publicado; aguardando o cliente fornecer a conta do Mercado Pago para cadastrar as chaves e testar ([detalhes](etapa-5-pagamentos.md)) |
| 6 | Frete (peso e dimensões, Melhor Envio/Correios, ViaCEP) | — |
| 7 | Bebidas alcoólicas (se o dono confirmar) | — |
| 8 | Painel administrativo real (dono e funcionário) | Pronta, aguardando aprovação ([detalhes](etapa-8-painel.md)) |
| 9 | Produção (SEO, LGPD, políticas, proteção contra bots, monitoramento, deploy) | — |

## Projeto no Supabase

- Projeto `insanity-store`, região São Paulo (sa-east-1), plano grátis. Criado em 22/12/2026.
- Migrations e seed aplicados e conferidos contra os arquivos do repositório (mesmo conteúdo).
- Verificação de segurança no próprio projeto: `tests/db/verificar-servidor.sql` (rode no SQL Editor; não grava nada).
- Etapa 3: `is_admin`, `alcohol_sales_enabled` e `category_is_adult` foram para o schema `private`
  (fora da API). Aviso aceito de propósito: `get_order_by_token` continua pública porque abre o
  pedido de quem comprou sem conta, e só responde com o código e o token secreto do pedido.
- Aviso "proteção contra senhas vazadas": recurso do plano pago do Supabase. O site já exige
  8+ caracteres com letras e números.
- Pendente no painel do Supabase: regras de login (ver README) e envio das fotos de demonstração.

## Onde entra cada pedido feito durante o projeto

| Pedido | Onde |
|---|---|
| **Peso no cadastro** | Banco: pronto na Etapa 1 (`weight_grams` e dimensões em cm por produto). Formulário do painel: pronto (Etapa 8). Passa a ser obrigatório para entrega na Etapa 6, porque o frete por CEP depende dele. |
| **Banco de dados** | Etapa 1. |
| **Formas de pagamento** | Pix, cartão e boleto já estão no banco (Etapa 1). Integração com o Mercado Pago Checkout Pro na Etapa 5. |
| **Segurança no pagamento** | Etapa 5: dados de cartão nunca passam pelo nosso servidor (ficam no Mercado Pago); preço recalculado no servidor (Etapa 4); webhook com assinatura verificada; Access Token só em variável de ambiente do servidor; status atualizado de forma idempotente. |
| **Proteção contra contestação ("não recebi" / chargeback)** | **Obrigatório, não esquecer.** Já pronto (Etapa 5): estorno ou contestação antes do envio cancela o pedido e devolve o estoque; depois do envio só marca `estorno_apos_envio` para a loja responder; histórico do pedido com datas, itens, endereço e nº do pagamento. **Etapa 6:** código de rastreio em todo envio (automático com Melhor Envio), rastreio na página do pedido e data de entrega registrada. **Etapa 8 (pronto):** alerta de pedido em disputa (pagamento `in_mediation` marca o pedido); "Enviado" exige rastreio; comprovante de entrega (foto ou PDF, guardado em local privado); retirada na loja exige o nome de quem retirou; "Resumo para contestação" com todas as provas e horários, pronto para imprimir ou salvar em PDF e enviar ao Mercado Pago. **Etapa 9:** política de trocas e devoluções (direito de arrependimento de 7 dias, CDC; texto do advogado) e WhatsApp de atendimento visível. **Orientação para a loja:** enviar sempre com rastreio, entrega com assinatura nos pedidos de valor alto, valor declarado/seguro, nota fiscal em toda venda, foto do pacote antes de despachar e responder às reclamações no prazo do Mercado Pago. |
| **Política de privacidade** | Texto e página na Etapa 9. O banco já guarda a versão aceita e a data (Etapa 1). O texto final precisa ser revisado pelo advogado ou contador da loja. |
| **Segurança e LGPD** | Etapa 1: dados pessoais só visíveis ao próprio cliente e ao admin (RLS testado); aceite da política e consentimento de marketing separados; exclusão de conta apaga perfil e endereços. Etapa 9: banner de cookies, página "excluir minha conta" e política publicada. |

## Acessos do painel (Etapa 8)

Duas pessoas, cada uma com login próprio e verificação em duas etapas obrigatória.
As regras ficam **no banco** (não só na tela): mesmo chamando a API direto, o funcionário
não passa do que está liberado.

| O que | Dono (`admin`) | Funcionário (`catalogo`) |
|---|---|---|
| Cadastrar e editar produtos (nome, fotos, descrição, país, categoria) | Sim | Sim |
| Preço e promoção | Sim | Só ao cadastrar; produto novo fica despublicado até o dono conferir *(suposição; confirmar)* |
| Publicar/despublicar, +18, excluir | Sim | Não |
| Estoque | Sim | Sim, com registro de quem alterou *(suposição; confirmar)* |
| Categorias e países | Sim | Sim *(confirmado)*; excluir e +18 só o dono |
| Pedidos, clientes, pagamentos | Sim | Não *(suposição; dá para liberar "ver e marcar envio" depois)* |
| Configurações da loja e acessos do painel | Sim | Não |

## Informações que dependem do dono

- CNPJ, razão social e endereço de envio (origem do frete) — Etapa 6
- Conta Mercado Pago (credenciais de teste e de produção) — Etapa 5
- WhatsApp, e-mail de atendimento e horários — `settings` (hoje vazios)
- Política de troca e devolução, prazos e regiões de entrega
- Se vende bebida alcoólica online — Etapa 7 (a venda começa desligada)
- Catálogo real: produtos, fotos, preços, estoque, peso e dimensões
- Prazo para pedido não pago expirar (hoje 72 h, por causa do boleto)
- Textos oficiais: política de privacidade, política de cookies e termos de uso (advogado) — Etapa 9
- Encarregado de dados (DPO) ou responsável pela LGPD e contato para pedidos de titulares — Etapa 9
- Prazo de guarda dos pedidos para fins fiscais (contador) — Etapa 9
- Domínio da loja (para Cloudflare, e-mails e Turnstile) — Etapa 9
- Serviço de envio de e-mails (ex.: Resend): o Supabase grátis só envia e-mails de login para a equipe — Etapa 3/9

## Lista de conformidade e integrações (itens 39 a 50)

| Item | Onde | Observação |
|---|---|---|
| 39. Política de privacidade | Etapa 9 (página); Etapa 3 já registra o aceite com versão e data do servidor | Texto escrito ou revisado pelo advogado da loja. O site não inventa política. A versão vigente fica em `settings.privacy_policy_version`. |
| 40. Política de cookies | Etapa 9 | Hoje o site usa só armazenamento necessário (carrinho, favoritos, login). Texto depende das ferramentas escolhidas (análise, anúncios). |
| 41. Termos de uso | Etapa 9 (página + aceite no checkout, Etapa 4) | Texto do advogado: trocas, devoluções, prazos, direito de arrependimento (CDC). |
| 42. Consentimento de cookies | Etapa 9, só se houver cookies não essenciais | Sem Google Analytics, Meta Pixel e afins não há o que consentir; o banner entra junto com essas ferramentas e bloqueia todas até o aceite. |
| 43. Proteção de dados pessoais | Etapas 1 e 3 (feito) | RLS testado no projeto real; cada cliente só vê os próprios dados; admin só com MFA; segredos fora do código. |
| 44. Correção e exclusão de dados | Correção: Etapa 3 (Minha conta). Exclusão e cópia dos dados: Etapa 9 | "Excluir minha conta" por função no servidor: apaga login, perfil e endereços; pedidos ficam anonimizados pelo prazo fiscal exigido em lei (prazo a confirmar com o contador). |
| 45. Plano de resposta a incidentes | Etapa 9 (`docs/incidentes.md`) | Passo a passo técnico (conter, trocar chaves, investigar, registrar). Comunicação à ANPD e aos titulares: responsável e prazos a definir com o advogado. |
| 46. Cloudflare | Etapa 9, ao ligar o domínio | A Vercel já tem firewall e proteção contra DDoS. Usar Cloudflare na frente da Vercel não é recomendado pela própria Vercel; Cloudflare faz mais sentido como DNS e para o Turnstile (item 48). |
| 47. Supabase | Etapas 1 a 3 (feito) | Banco, login, regras de acesso e, nas Etapas 4 e 5, as funções do servidor. |
| 48. Proteção contra bots | Etapa 9 (cadastro, login, esqueci a senha e checkout) | O login do Supabase aceita Cloudflare Turnstile ou hCaptcha, não o Google reCAPTCHA. Recomendado: Turnstile (grátis, sem quebra-cabeça para o cliente). |
| 49. Sentry | Etapa 9 | Sem dados pessoais nos relatórios (e-mail, endereço, CPF mascarados) e sem gravação de tela. |
| 50. Pagamentos | Etapa 5: Mercado Pago | Um provedor por vez. O código fica separado em `paymentService.js` para trocar por PagBank ou Stripe depois, se compensar nas taxas. |
