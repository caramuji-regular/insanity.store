# Etapa 4 · Checkout e pedido no servidor

## O que mudou

**Pedido é criado só pelo servidor.** O botão "Registrar pedido" chama a Edge Function
`create-order` (`supabase/functions/create-order`), que chama `public.create_order()` no banco
com a chave do servidor. O navegador envia só o que o cliente escolheu: produtos e
quantidades, contato, forma de entrega, endereço e forma de pagamento. Preço, frete e total
enviados pelo navegador são ignorados.

O banco (`supabase/migrations/20261222150000_criar_pedido.sql`):

- recalcula o preço de cada item (`final_price`, já com promoção) e o frete (tabela
  `shipping_options`);
- trava os produtos do pedido e desconta o estoque na mesma operação. Dois clientes não
  conseguem comprar a mesma última unidade (testado com dois pedidos simultâneos);
- recusa produto inexistente, inativo ou esgotado, e +18 enquanto a venda de álcool estiver
  desligada. Com a venda ligada, exige data de nascimento e maioridade e grava a hora da
  confirmação;
- **evita pedido duplicado**: cada tentativa leva uma chave. Clique duplo ou reenvio após
  falha de rede devolvem o mesmo pedido. Depois de uma recusa (ex.: sem estoque), a próxima
  tentativa é um pedido novo;
- limita a 5 os pedidos aguardando pagamento por e-mail em 24 h, para ninguém "segurar" o
  estoque;
- cria o pedido como **Aguardando pagamento**, com prazo `settings.order_expiry_hours`
  (hoje 72 h).

**Estoque acompanha o status.**
- Pedido cancelado devolve o estoque, se ainda não tinha sido enviado.
- Pedido cancelado não pode ser reaberto (faça um novo).

**Expiração automática.**
- `public.expire_orders()` cancela os pedidos vencidos, com a nota "Pedido expirou sem
  pagamento" no histórico, e devolve o estoque.
- Roda a cada 10 minutos no Supabase (pg_cron, tarefa `expirar-pedidos`).
- Não existe status "expirado": pedido vencido vira **cancelado**.

**Site.**
- Checkout:
  - A ordem das etapas agora é Identificação → **Entrega** → Endereço → Pagamento → Revisão.
    Quem escolhe retirar na loja pula o endereço.
  - Cliente logado tem o endereço padrão já preenchido e atalhos para os outros endereços
    salvos.
  - O bairro passou a ser opcional, como em "Minha conta".
  - O aceite da política de privacidade só aparece quando a versão da política estiver
    configurada.
  - Mensagens claras para: sem estoque (o carrinho é atualizado), produto fora de venda,
    entrega indisponível, idade, limite de pedidos, sessão expirada e falha de conexão.
- Confirmação: código do pedido, status, aviso de que **nenhuma cobrança foi feita** e até
  quando os produtos ficam reservados.
- Nova página **Acompanhar pedido** (`/pedido/IS-1234?t=…`). Funciona sem conta, pelo link
  secreto mostrado na compra. Token errado mostra "Pedido não encontrado".
- "Minha conta" → Pedidos ganhou o link **Detalhes**.

## Testes

- `npm run test:db`: 158 verificações, 34 novas nesta etapa, incluindo:
  - a corrida de dois pedidos simultâneos pela última unidade;
  - recalcular o total e ignorar o preço do navegador;
  - chave repetida;
  - chave de outro cliente;
  - cancelar devolve o estoque;
  - não reabrir pedido cancelado;
  - todos os motivos de recusa;
  - regras de idade;
  - limite de pedidos;
  - expiração com histórico;
  - visitante e cliente não chamam `create_order` nem `expire_orders` direto.
- `tests/db/verificar-servidor.sql` ganhou as checagens 20 a 22 (permissões das funções
  novas). As três passaram no projeto real.
- A função publicada foi testada direto com:
  - preço adulterado (ignorado);
  - envio repetido (mesmo pedido);
  - falta de estoque;
  - bebida alcoólica;
  - JSON quebrado;
  - token falso (401);
  - método GET (405).
- Teste no navegador contra o banco real: **27/27**. Cobriu:
  - compra de visitante com entrega;
  - clique duplo gera um envio só;
  - total certo;
  - carrinho esvaziado;
  - página do pedido, inclusive com token errado ou malformado;
  - retirada pulando o endereço;
  - sem estoque com mensagem clara;
  - nova chave depois de recusa e a mesma chave depois de falha de rede;
  - cliente logado com endereço salvo;
  - pedido aparecendo em "Minha conta" com link de detalhes;
  - nenhum erro de JavaScript.
- Os 18 pedidos de teste (IS-1045 a IS-1062, e-mails `e2e-…@example.com`) foram cancelados,
  marcados como `is_demo` e tiveram o estoque devolvido. Isso conferiu no servidor real que
  cancelar devolve o estoque.

## O que configurar

- **Nada obrigatório agora.** A função usa variáveis que o Supabase já fornece.
- Opcional, quando tiver o domínio:
  - Defina o segredo `ALLOWED_ORIGINS` da função (ex.:
    `https://insanitystore.com.br,https://www.insanitystore.com.br`) em Supabase → Edge
    Functions → Secrets.
  - Isso faz só o seu site poder chamar a função pelo navegador. Hoje aceita qualquer
    origem, o que é seguro, porque a função não confia em nada que o navegador manda.
- Prazo para pagar: `settings.order_expiry_hours` (72 h). Diga se quer outro valor. Com Pix,
  algo como 1 h a 24 h é comum.
- Publicar a função de novo após mudanças: `supabase functions deploy create-order`.

## Limites conhecidos (próximas etapas)

- Sem cobrança: o pedido fica aguardando até expirar (Etapa 5, Mercado Pago).
- Frete por tabela fixa (Etapa 6, por CEP).
- O e-mail de confirmação do pedido entra com o provedor de e-mail (Etapa 5/9).
- O painel ainda não lista nem muda pedidos (Etapa 8).
