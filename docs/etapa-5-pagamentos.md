# Etapa 5 · Pagamento pelo Mercado Pago (Checkout Pro)

## Como funciona

1. O cliente registra o pedido (Etapa 4). O site chama a função `order-payment`, que cria a
   cobrança no Mercado Pago com os valores **do banco**: itens, preços e frete. O cliente é
   levado à página segura do Mercado Pago.
2. O cliente paga lá, com Pix, cartão ou boleto, conforme o que escolheu no checkout.
   **Os dados do cartão são digitados no Mercado Pago e nunca passam pelo site nem pelo
   nosso servidor.**
3. O Mercado Pago avisa a função `mp-webhook`, que:
   - confere a **assinatura secreta** do aviso. Aviso sem assinatura válida é recusado;
   - **não confia no conteúdo do aviso**: consulta o pagamento direto na API do Mercado Pago
     com o Access Token;
   - aplica o resultado no banco com `public.apply_payment()`.
4. O cliente volta para uma das páginas de resultado do site: `/pagamento/aprovado`,
   `/pagamento/pendente` ou `/pagamento/recusado` (arquivo `src/pages/PaymentResult.jsx`).
   O endereço é só uma dica: a página pede ao servidor para conferir o pagamento no Mercado
   Pago e mostra o que foi confirmado. Digitar "aprovado" no endereço não aprova nada. O
   botão "Já paguei, atualizar" faz a mesma conferência, e "Tentar pagar de novo" aparece
   quando o pagamento foi recusado.
5. O painel (Resumo e Pedidos) se atualiza sozinho a cada 30 segundos e quando a pessoa volta
   para a aba, então o pedido pago aparece sem recarregar a página.

### Por que Preferences, e não a API de Orders

O Checkout Pro funciona só com a API de **Preferences** (`/checkout/preferences`). A API de
Orders é usada pelo Checkout Transparente (cartão digitado dentro do site), QR Code e Point.
Mudar para ela exigiria um formulário de cartão dentro do site, o que muda o design e aumenta
a responsabilidade da loja com dados de cartão.

### Contas de teste

- As **Credenciais de teste** da aplicação pertencem a um vendedor de teste que o próprio
  Mercado Pago cria. O pagamento de teste precisa ser feito por um **comprador de teste**
  (painel → Contas de teste), numa janela anônima.
- O Mercado Pago recusa pagamentos que misturam conta real e de teste ("uma das partes é de
  teste"). Por isso, quando o Access Token é de uma conta de teste, a cobrança vai **sem o
  e-mail do cliente** (`isTestAccount()` em `_shared/mercadopago.ts`). Com a conta real da
  loja, o e-mail vai normalmente.
- Cartão de teste aprovado: Visa `4235 6477 2802 5682`, validade `11/30`, CVV `123`, nome
  `APRO`, CPF `12345678909`.

### Variáveis de ambiente

Todas estão documentadas em `.env.example`, na parte "Servidor de pagamento". Os valores ficam
só nos segredos do Supabase (Edge Functions → Secrets), nunca no Git nem no front-end.

## Regras do banco (`supabase/migrations/20261223120000_pagamentos.sql`)

- **Aprovado com o valor certo** (igual ao total calculado pelo banco, em reais): o pedido
  vira **Aprovado**. Ficam gravados a data do pagamento e a forma usada de fato. O pedido para
  de expirar.
- **Valor ou moeda diferente: nunca aprova.** O pedido fica marcado `valor_divergente` para a
  loja ver.
- **O mesmo aviso repetido não muda nada.** O Mercado Pago reenvia avisos, e o histórico não
  duplica.
- **Recusado:** o pedido continua aguardando e o cliente pode tentar de novo.
- **Boleto ou Pix gerado e ainda não pago:** a reserva do estoque é estendida até o vencimento
  mais 1 dia, no máximo 7 dias desde o pedido.
- **Pagamento devolvido ou contestado antes do envio:** o pedido é cancelado e o estoque volta.
  Depois do envio, o pedido só é marcado (`estorno_apos_envio`).
- **Pago depois de expirar:** o pedido continua cancelado, porque o estoque já foi devolvido.
  Ele fica marcado `pago_apos_cancelamento` para a loja decidir entre separar de novo ou
  devolver o dinheiro.
- **Pago duas vezes:** fica marcado `pagamento_duplicado` para a loja devolver um dos
  pagamentos.
- **Tabela `payments`:** guarda só o necessário (nº do pagamento, status, valor, forma). Nada
  de dados de cartão nem documento do pagador. Só o admin, com verificação em duas etapas, lê
  essa tabela, e ninguém grava nela pela API.
- As marcações para a loja aparecem no painel na Etapa 8.

## Testes

- `npm run test:db`: 185 verificações, 27 novas, cobrindo todas as regras acima e as
  permissões.
- `deno test supabase/functions/_shared/`: 4 testes da conferência de assinatura:
  - assinatura certa é aceita;
  - id trocado é recusado;
  - segredo, horário ou formato errado são recusados;
  - id alfanumérico é tratado corretamente.
- `tests/db/verificar-servidor.sql`: checagens 23 a 25 (permissões e RLS de pagamentos), ok no
  projeto real.
- Funções publicadas, sem as chaves:
  - pagar e o aviso respondem "não configurado" (503);
  - pedido inválido é recusado (400);
  - GET é recusado (405).
- Checkout no navegador contra o banco real: **30/30**. Sem as chaves, o pedido é registrado e
  aparece o aviso "pagamento online ainda não está ativo", com o botão para pagar depois.
- **Teste com o Mercado Pago de verdade (27/12/2026), com contas de teste:**
  - IS-1087: pago e aprovado no Mercado Pago, aviso assinado recebido. O banco **recusou
    aprovar** porque o Mercado Pago informou só o valor dos produtos (o frete ia separado em
    `shipments`). Ficou marcado `valor_divergente`, como manda a regra. Corrigido: o frete vai
    como item da cobrança, e `paidAmount()` soma `shipping_amount` em cobranças antigas.
  - IS-1088 (depois da correção): pago com cartão de teste `APRO`, um único aviso assinado,
    pedido **Aprovado** sozinho, pagamento nº gravado, aparece aprovado no painel e na página
    `/pagamento/aprovado`.

### Como fazer o pagamento de teste

- O Access Token no Supabase é o de **produção da conta vendedora de teste**
  (TESTUSER8754…), da aplicação criada dentro dela. As "Credenciais de teste" da aplicação
  da conta real usam uma vendedora automática que não aceitou o comprador de teste.
- Pague numa **janela anônima nova, sem nenhuma conta logada**. Se a vendedora de teste
  estiver logada, o botão Pagar fica cinza (ela não pode comprar dela mesma).
- Escolha **Cartão** (sem conta), cartão `4235 6477 2802 5682`, `11/30`, CVV `123`, nome
  `APRO`, e o e-mail do comprador de teste no formato `test_user_<número>@testuser.com`.
- Para vender de verdade: troque `MP_ACCESS_TOKEN` e `MP_WEBHOOK_SECRET` pelos da **conta real
  da loja** (Credenciais de produção + Webhooks da aplicação dela).

## O que você precisa fazer

### 1. Criar a aplicação no Mercado Pago (com a conta da loja)

- Abra <https://www.mercadopago.com.br/developers> e entre com a conta do Mercado Pago da
  loja.
- Vá em **Suas integrações → Criar aplicação**.
- Escolha **Pagamentos online**, depois **Checkout Pro**.

### 2. Guardar as chaves no Supabase (nunca no chat, no código ou no Git)

- No Mercado Pago, abra **Credenciais de teste** e copie o **Access Token**.
- No Supabase, abra o projeto `insanity-store` e vá em **Edge Functions → Secrets** (ou
  **Project Settings → Edge Functions**).
- Crie estes segredos:

| Nome | Valor |
|---|---|
| `MP_ACCESS_TOKEN` | o Access Token **de teste**, por enquanto |
| `SITE_URL` | endereço do site (ex.: o link da Vercel). Opcional enquanto testamos. |
| `MP_STATEMENT_DESCRIPTOR` | opcional: nome na fatura do cartão (até 13 letras). Você decide o texto. |

### 3. Cadastrar o aviso de pagamento (webhook)

- Na aplicação do Mercado Pago, vá em **Webhooks → Configurar notificações**.
- Em **URL de teste**, coloque:
  `https://xbsbdhnpwiyiirclxeeo.supabase.co/functions/v1/mp-webhook`
- Marque o evento **Pagamentos** e salve.
- Copie a **Assinatura secreta** que aparece.
- No Supabase, crie o segredo `MP_WEBHOOK_SECRET` com esse valor.

### 4. Avisar que terminou

- Eu crio um pedido de teste e confiro que a página do Mercado Pago abre com o valor certo.
- O pagamento de teste em si (cartão de teste do Mercado Pago) você faz uma vez pelo celular
  ou computador. Eu não consigo abrir o site do Mercado Pago daqui.
- Depois eu confiro se o pedido virou "Aprovado" sozinho.

### Para vender de verdade (Etapa 9)

- Troque `MP_ACCESS_TOKEN` pelo Access Token de **produção**.
- Cadastre a **URL de produção** do webhook, com o mesmo endereço.
- Troque `MP_WEBHOOK_SECRET` pela assinatura de produção.
- Defina `SITE_URL` com o domínio da loja.

## Decisões que são suas

- **Parcelamento:** hoje vale o padrão da sua conta Mercado Pago. Diga se quer limitar o
  número de parcelas ou oferecer parcelas sem juros.
- **Prazo para pagar:** hoje é 72 h (`settings.order_expiry_hours`).
- **Avisos por e-mail ao cliente:** o recibo do pagamento o próprio Mercado Pago envia. O
  e-mail da loja (pedido recebido, pedido enviado) entra com o provedor de e-mail.
