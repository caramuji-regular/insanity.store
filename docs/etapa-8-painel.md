# Etapa 8 · Painel administrativo de verdade

## O que mudou

**Dois tipos de acesso, com as regras no banco.** O painel (`/admin`) volta a funcionar,
agora lendo e gravando no Supabase. Toda regra abaixo é conferida pelo **banco**, não só
escondida na tela: mesmo chamando a API direto, ninguém passa do que está liberado.

| O que | Dono (`admin`) | Funcionário (`catalogo`) |
|---|---|---|
| Cadastrar e editar produtos (nome, marca, descrição, país, categoria, fotos, novidade, destaque) | Sim | Sim |
| Peso e medidas para o frete | Sim | Sim |
| Estoque | Sim | Sim (fica no histórico) |
| Preço e promoção | Sim | Só ao cadastrar produto novo; depois, só o dono |
| Publicar/despublicar produto, marcar +18 | Sim | Não. Produto novo do funcionário nasce **despublicado** |
| Excluir produto, categoria ou país | Sim | Não |
| Criar e editar categorias e países | Sim | Sim (categoria +18: só o dono) |
| Pedidos, clientes, pagamentos | Sim | Não vê |
| Configurações da loja, equipe e histórico de alterações | Sim | Não vê |

Os dois precisam de **senha + código do app autenticador** (verificação em duas etapas).
Só com a senha, a conta não tem acesso a nada do painel.

**Equipe e acessos** (`/admin/equipe`, só o dono):
- a pessoa cria uma conta normal no site; o dono digita o e-mail e escolhe o acesso;
- a lista mostra quem já cadastrou a verificação em duas etapas;
- o dono não consegue tirar nem rebaixar o próprio acesso (a loja nunca fica sem dono);
- uma pessoa tem um acesso só (trocar "Catálogo" por "Dono" substitui).

**Histórico de alterações** (`/admin/historico`, só o dono): quem mudou o quê e quando em
produtos, fotos, categorias, países, configurações, opções de entrega e acessos. Mostra o
valor antigo e o novo (ex.: "estoque: 12 → 13"). Mudanças de status dos pedidos ficam no
histórico de cada pedido.

**Pedidos** (`/admin/pedidos`, só o dono):
- lista com busca, filtros por status e aba **Alertas**;
- o status segue uma ordem e o banco recusa pular etapas:
  `Aguardando → Pagamento aprovado → Em preparação → Enviado → Entregue`, e
  `Cancelado` a partir de qualquer um antes de "Entregue";
- **Enviado** exige código de rastreio (grava a data e hora do envio);
- **Retirada na loja** não passa por "Enviado"; "Entregue" exige o nome de quem retirou;
- **aprovar à mão** (pagamento recebido fora do site) e **cancelar** exigem o motivo, que vai
  para o histórico;
- pedido entregue ou cancelado não muda mais;
- o dono não altera valores, itens nem dados do cliente no pedido; só os campos de
  acompanhamento (rastreio, transportadora, quem recebeu, observação da entrega, anotação
  interna, alerta resolvido).

**Proteção contra "não recebi" e chargeback** (itens prometidos para a Etapa 8):
- **comprovante de entrega**: foto ou PDF guardado num local **privado** do Supabase
  (`delivery-proofs`); só o dono abre, por link que vale 10 minutos;
- **alerta "em disputa"**: quando o cliente abre reclamação no Mercado Pago (pagamento
  `in_mediation`), o pedido ganha o alerta automaticamente (junto com os alertas da Etapa 5:
  valor diferente, pago após cancelar, estorno após envio, pagamento em dobro);
- **"Resumo para contestação"**: botão no pedido que imprime (ou salva em PDF) uma folha com
  comprador, itens, valores, pagamento, endereço, rastreio, data e hora de envio e entrega,
  quem recebeu, comprovante e a linha do tempo completa. É o que se envia ao Mercado Pago.

**Dashboard**: para o dono, pedidos para enviar, aguardando pagamento, alertas, estoque baixo,
vendas pagas dos últimos 30 dias e gráfico dos últimos 14 dias (sem pedidos de demonstração);
para o funcionário, só números do catálogo.

**Configurações** (só o dono): contato, regras de venda, alerta de estoque, **prazo para pagar**
(horas) e **versão da política de privacidade**, gravados no banco.

## Arquivos

- `supabase/migrations/20261223130000_papel_funcionario.sql`: novo tipo de acesso `catalogo`.
- `supabase/migrations/20261223130100_painel.sql`: regras do funcionário, histórico de
  alterações, colunas de envio e entrega, ordem dos status, `admin_set_order_status`,
  comprovantes, alerta de disputa, equipe e resumo do painel.
- `src/services/admin.js`: tudo que o painel lê e grava.
- `src/admin/*`: telas ligadas ao banco; novas `AdminStaff.jsx` e `AdminHistory.jsx`.
- `src/layouts/AdminLayout.jsx`: menu conforme o acesso; `OwnerOnly` para telas do dono.
- `tests/db/etapa8.test.sql`: testes de dono, funcionário e cliente, ordem dos status, provas e disputa.

## Testes

- `npm run test:db`: **255 testes OK** (eram 185), incluindo a corrida pela última unidade.
  Os testes das Etapas 1, 4 e 5 foram ajustados para a nova ordem dos status.
- Teste de ponta a ponta no **Supabase real** com contas de teste (dono e funcionário, com
  senha e código do app): **46/46 OK**. Inclui tentativas de burlar a tela chamando a API
  direto (funcionário mudando preço, lendo pedidos, se promovendo a dono; dono mudando o valor
  do pedido; comprovante por link público). Todas recusadas.
- Build do site OK. Os pedidos e o produto de teste foram marcados como teste ou apagados, e o
  estoque voltou ao valor anterior.

## O que você precisa fazer

1. **Dono e funcionário criam conta** no site (Entrar → Criar conta) e confirmam o e-mail.
2. Me mandem os dois e-mails: dou o acesso de dono ao primeiro. Depois, o próprio dono libera o
   funcionário em **Equipe e acessos**.
3. Cada um entra em `/admin` e cadastra a verificação em duas etapas no celular
   (Google Authenticator, Microsoft Authenticator ou similar).
4. Depois que o dono entrar, eu removo as contas de teste (`e2e-…@example.com`).

## Limites conhecidos

- O funcionário não vê pedidos. Se quiser que ele marque envios, dá para liberar
  "ver pedidos e marcar enviado" sem mostrar pagamentos (decisão do dono).
- Rastreio automático (Melhor Envio) e a página do pedido mostrando o rastreio ao cliente
  são da Etapa 6.
- A lista de pedidos mostra os 200 mais recentes; os antigos aparecem pela busca.
