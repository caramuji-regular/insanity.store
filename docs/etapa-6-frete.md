# Etapa 6 · Frete pelo Melhor Envio

## Como funciona

1. **Cotação (carrinho e checkout).** O cliente digita o CEP. O site chama a função
   `shipping-quote`, que:
   - lê do **banco** o peso, as medidas e o preço (valor declarado) de cada produto;
   - pede a cotação ao Melhor Envio (`/api/v2/me/shipment/calculate`), da origem configurada
     no painel até o CEP do cliente;
   - **salva a resposta** (`shipping_quotes`, válida por 30 minutos) e devolve as
     transportadoras, os preços e os prazos que a API respondeu.
   Nada é inventado: se a API não responder, o site diz que não deu para calcular e oferece a
   retirada na loja. Produto sem peso ou medidas no cadastro não é cotado.
2. **Escolha e pedido.** O cliente escolhe a modalidade. O pedido manda só o número da
   cotação e o serviço escolhido. O banco (`create_order`) confere que a cotação:
   - existe e tem menos de 30 minutos;
   - é do mesmo CEP do endereço;
   - é dos mesmos produtos e quantidades;
   - tem o serviço escolhido.
   O preço do frete vem da cotação salva, nunca do navegador. O pedido guarda a cotação
   escolhida (transportadora, serviço, preço, prazo e pacotes). Para entrega, o checkout pede
   também o **CPF de quem recebe** e o bairro, que a etiqueta exige.
3. **Antes do pagamento.** A função `order-payment` cota de novo antes de abrir o Mercado
   Pago:
   - se o frete ficou **mais caro** (ou o serviço sumiu), o pedido é cancelado sem cobrança,
     o estoque volta e o cliente refaz o pedido com o valor atual;
   - se ficou igual ou mais barato, segue com o valor do pedido;
   - se a API estiver fora, só segue se a cotação tiver menos de 30 minutos.
4. **Etiqueta (painel do dono).** No pedido, a área "Etiqueta (Melhor Envio)" mostra os botões:
   - **Gerar etiqueta**: põe no carrinho do Melhor Envio, paga com o saldo da conta e gera a
     etiqueta. Só funciona com o pedido **pago** (pagamento aprovado com o valor certo e sem
     pendência) e com os dados do remetente preenchidos. Pede a chave da NF-e, a não ser que
     a declaração de conteúdo esteja ligada.
   - **Imprimir**: abre o PDF da etiqueta.
   - **Atualizar rastreio**: consulta o status no Melhor Envio.
   - **Cancelar etiqueta**: antes da postagem; o valor volta para o saldo.
   Cada passo da compra fica gravado (`shipments.step`: novo → carrinho → pago → gerado).
   Clicar duas vezes não compra duas etiquetas. Se der erro no meio, clicar de novo continua
   de onde parou.
5. **Rastreio.** O Melhor Envio avisa a função `me-webhook` a cada mudança. A função confere a
   assinatura `X-ME-Signature`. A consulta manual e uma tarefa de hora em hora fazem o mesmo
   pelo outro caminho.
   - Postado com código de rastreio: o pedido vira **Enviado** e guarda o código e a
     transportadora.
   - Entregue: o pedido vira **Entregue**, com a data (prova contra "não recebi").
   - O mesmo aviso repetido não muda nada.
   O cliente vê a transportadora, o prazo, o código e o link de rastreio em "Acompanhar
   pedido".

## Conexão com a conta (OAuth 2.0)

- Em **Painel → Configurações → Frete**, o dono (com verificação em duas etapas) clica em
  **Conectar Melhor Envio**, entra na conta dele no Melhor Envio e autoriza.
- O retorno (`me-oauth-callback`) confere um código de uso único (10 minutos, preso ao dono),
  troca a autorização pelos tokens e grava no banco, no schema `private`, que fica fora do
  alcance do site.
- O token vale 30 dias e o de renovação 45. As funções renovam sozinhas quando falta menos de
  7 dias e, se o Melhor Envio recusar o token, renovam e tentam de novo uma vez. Duas
  renovações ao mesmo tempo não se atropelam.
- Se a loja ficar mais de 45 dias sem nenhuma consulta de frete, a conexão vence: o painel
  mostra "Não conectado" e basta conectar de novo.

## Segurança

- **Segredos.** `ME_CLIENT_ID` e `ME_CLIENT_SECRET` ficam só nos segredos das Edge Functions.
  Os tokens da conta ficam só no banco (schema `private`, sem acesso pela API). O painel vê se
  está conectado, nunca o token.
- **Quem mexe em etiqueta.** Só o dono com verificação em duas etapas compra, imprime ou
  cancela etiqueta. O funcionário (catálogo) não vê pedidos nem etiquetas.
- **Remetente.** A configuração do remetente (documento e endereço) só o dono vê.
- **Avisos.** Aviso sem assinatura válida recebe 401. Etiqueta que não é da loja é ignorada.
- **Logs.** Os logs não levam tokens; o texto passa por um filtro que esconde tokens.
- **Abuso.** A cotação pública tem limite de 20 consultas por minuto por endereço, para
  proteger a cota da API (250 por minuto por conta).

## Nota fiscal

- Por padrão, a etiqueta é **comercial**: exige CNPJ, inscrição estadual e a **chave da NF-e**
  (44 dígitos), informada no pedido, no painel.
- A opção "Enviar com declaração de conteúdo" começa **desligada**. Ligue só se o contador
  confirmar, porque ela vale apenas para pessoa física ou empresa que não contribui com ICMS.
  Com ela ligada, a etiqueta vai sem NF-e e com inscrição "ISENTO", e a lista de produtos do
  pedido vai para a declaração eletrônica (DC-e).

## Limites conhecidos

- **Mais de um volume nos Correios.** Correios, J&T, Loggi, Total Express e iMile aceitam um
  volume por etiqueta. Se a cotação der mais de um pacote, o painel avisa e a etiqueta é
  feita direto no site do Melhor Envio.
- **Azul Cargo.** Não é vendida pela API (regra do Melhor Envio).
- **Sandbox.** Só Correios e Jadlog. O status muda sozinho a cada 15 minutos. O saldo é
  fictício.

## O que configurar

1. **Conta e aplicativo no Sandbox**: em sandbox.melhorenvio.com.br → Integrações →
   Área Dev → Novo aplicativo.
   - Endereço de retorno (callback): `https://xbsbdhnpwiyiirclxeeo.supabase.co/functions/v1/me-oauth-callback`
   - Webhook (Novo Webhook): `https://xbsbdhnpwiyiirclxeeo.supabase.co/functions/v1/me-webhook`
2. **Segredos no Supabase** (Edge Functions → Secrets): `ME_CLIENT_ID`, `ME_CLIENT_SECRET`,
   `ME_CONTACT_EMAIL` (e-mail técnico) e `ME_ENV=sandbox`.
3. **No painel → Configurações → Frete**: conectar, e preencher o CEP de origem e os dados
   do remetente.
4. **Produtos**: peso (g) e medidas (cm) reais de cada produto. Os produtos de demonstração
   têm medidas **de teste** (`supabase/scripts/demo-dimensions.sql`), só para testar.

### Ao lançar

- Criar um aplicativo na conta **real** da loja (melhorenvio.com.br), com os mesmos dois
  endereços.
- Trocar `ME_CLIENT_ID`, `ME_CLIENT_SECRET` e `ME_ENV=production` nos segredos.
- Conectar de novo pelo painel.
- Liberar o endereço `melhorenvio.com.br` na rede, se for testar daqui.

Não precisa mudar código.

## Arquivos

- **Banco** (`supabase/migrations/20261227120000_frete_melhor_envio.sql`):
  - `shipping_config`, `shipping_quotes`, `shipments`, `shipment_events`;
  - tokens em `private.me_auth`;
  - novas colunas em `orders`;
  - `create_order` com cotação;
  - funções `label_begin`, `label_update`, `shipment_apply_status`.
- **Funções do servidor** (`supabase/functions/`):
  - `shipping-quote`, `me-oauth`, `me-oauth-callback`, `shipping-label`, `me-webhook`;
  - `order-payment` (nova cotação antes de pagar);
  - módulos `_shared/melhorenvio.ts`, `label.ts`, `shipping.ts`, `http.ts`, `owner.ts`.
- **Site**:
  - `src/services/shipping.js`, `src/components/ShippingQuote.jsx`;
  - carrinho, checkout (CEP, opções, CPF, endereço pelo CEP via ViaCEP) e acompanhar pedido.
- **Painel**:
  - `src/admin/ShippingSettings.jsx` (conexão e remetente);
  - etiqueta no detalhe do pedido (`AdminOrders.jsx`).
- **Testes**:
  - `tests/db/etapa6.test.sql` (banco);
  - `supabase/functions/_shared/melhorenvio_test.ts` (assinatura, cotação, etiqueta).
