# Auditoria de segurança — 21/12/2026

Escopo: o que existe hoje. (1) Repositório do banco (Etapa 1: migrations, seed, scripts, config).
(2) Prévia compilada (`insanity-store.html`), cujo código-fonte ainda não está no repositório.
Não há sistema em produção, dados reais de clientes nem pagamentos reais.

## Vulnerabilidades encontradas

### Prévia (front) — não corrigível aqui sem o código-fonte

| # | Risco | Problema | Situação |
|---|---|---|---|
| P1 | **Crítico** | Login de admin fixo no código (`admin` / senha de demonstração), legível por qualquer pessoa no navegador | Pendente: removido na Etapa 3 |
| P2 | **Crítico** | Acesso ao `/admin` decidido só no navegador (`sessionStorage` `insanity:admin = "1"`): qualquer um vira admin pelo console | Pendente: Etapa 3 (o banco já exige admin + MFA) |
| P3 | **Crítico** | Preço, estoque e pedidos no `localStorage`: o cliente pode mudar o preço antes de finalizar, e o pedido sai com o preço do navegador | Pendente: Etapas 2 e 4 (o banco já recusa pedido vindo do navegador) |
| P4 | Médio | Confirmação de 18+ é só um clique, sem registro | Pendente: Etapa 7 (o banco já tem os campos) |

Verificado e sem problema: nenhuma chave de API no código; links externos com `rel="noreferrer"`;
nenhum HTML injetado (`dangerouslySetInnerHTML`) no código da loja; o pagamento é só um esboço
que nunca marca pedido como pago. **Não publique a prévia como loja real.**

### Banco e configuração — corrigido

| # | Risco | Problema | Correção |
|---|---|---|---|
| B1 | **Alto** | O Supabase dá a visitantes e clientes permissão total em toda tabela nova, inclusive `TRUNCATE`, que ignora o RLS. A proteção dependia de uma camada só, e os testes não simulavam esse padrão | Retiradas todas as permissões e devolvido só o necessário; objetos futuros não nascem liberados; testes agora simulam o padrão do Supabase |
| B2 | **Alto** | Painel admin protegido só por senha: uma senha vazada abriria pedidos e dados pessoais de todos os clientes | Papel admin só vale em sessão com verificação em duas etapas (MFA/TOTP) |
| B3 | Médio | Login com senha mínima de 6 caracteres, sem confirmação de e-mail e troca de senha sem reautenticação | Senha mínima 8 com letras e números, confirmação de e-mail, reautenticação para trocar senha, reenvio de e-mail a cada 60 s |
| B4 | Médio | Campos de texto sem limite (nome, endereço, contato, descrição): abuso de armazenamento, quebra de layout | Limites de tamanho em todos os campos; nome do cadastro cortado em 120 em vez de quebrar |
| B5 | Médio | Links e caminhos sem validação: link do Instagram aceitava `javascript:`, caminho da foto aceitava URL externa ou `../`, cores da embalagem iam direto para o CSS | Só `https://`, só caminho relativo do bucket, só cor hexadecimal |
| B6 | Baixo | Cliente podia alterar campos de controle do próprio perfil (data de criação) | Permissão por coluna: só dados pessoais e consentimentos |
| B7 | Baixo | Cliente logado podia consumir a numeração de pedidos | Permissão removida |

Já estava correto e continua testado: cliente só vê os próprios pedidos, endereços e perfil
(sem IDOR); cadastro público não cria admin, nem com `"role": "admin"` nos dados; ninguém além
do servidor cria pedido; preço, estoque, quantidade, total e status validados pelo banco.

### Não se aplica hoje

- **Planos Premium e assinaturas**: não existem no projeto.
- **Inteligência artificial**: o projeto não usa.
- **Cupons**: não existem na prévia. Se forem criados, a validação, os limites de uso e a validade ficam no servidor, na função de pedido.

## Pendências que precisam de intervenção

| Prioridade | O quê | Quando |
|---|---|---|
| Crítica | P1–P3: remover login de demonstração e dados no navegador | Etapas 2–3 (precisa do código-fonte) |
| Crítica | `create-order`: recalcular preço e frete no servidor, reservar estoque com trava de linha, chave de idempotência | Etapa 4 |
| Crítica | Pagamento: aprovar só pela consulta à API do Mercado Pago (nunca pelo retorno do navegador); validar assinatura `x-signature` e janela de tempo do webhook; conferir valor, moeda e `external_reference` contra o pedido; ID do pagamento único (impede reutilizar comprovante); processamento idempotente | Etapa 5 |
| Alta | CAPTCHA (Cloudflare Turnstile ou hCaptcha) no cadastro e no checkout; limite de pedidos por IP na `create-order` | Etapas 3–4 |
| Alta | Cabeçalhos de segurança na Vercel: CSP, HSTS, `X-Content-Type-Options`, `Referrer-Policy`, `frame-ancestors` | Etapa 9 |
| Alta | Ao criar o projeto Supabase: aplicar a configuração de login (`npx supabase config push`), ativar proteção contra senhas vazadas se o plano permitir, conferir a política de backup do plano | Ao criar o projeto |
| Média | LGPD: pedidos guardam nome, e-mail e endereço depois da exclusão da conta (registro de venda). Definir o prazo com o contador e anonimizar depois dele | Etapa 9 |
| Média | Registro de ações do admin (preço, estoque, status) | Etapa 8 |
| Média | GitHub: ativar *secret scanning*, *push protection* e Dependabot | Ao criar o repositório |

## Testes realizados

| Teste | Resultado |
|---|---|
| `npm run test:db` (Postgres 16 com simulação das permissões do Supabase) | **96 verificações, todas passando** |
| Controle 1: sem a migration de segurança | Testes falham (visitante volta a ter acesso de tabela) |
| Controle 2: sem a exigência de MFA no admin | Testes falham (admin só com senha volta a ter poder) |
| Controle 3: sem a regra de preço > 0 | Testes falham |
| Busca de segredos (detect-secrets) em todos os arquivos do repositório | 5 alertas em `config.toml`, todos referências `env(...)`, sem valor |
| Busca de segredos no histórico do Git | Nada encontrado |
| Busca de chaves (Mercado Pago, Supabase, AWS, Google, GitHub, JWT) na prévia | Nada encontrado |
| `.env`, `.env.*`, `supabase/.temp`, `node_modules` fora do Git | Confirmado (`git check-ignore`) |
| `npm audit` | 0 vulnerabilidades |

Não testado ainda, porque não existe: login no front, checkout, pagamento, Edge Functions,
consultor de segurança do Supabase (o projeto ainda não foi criado), testes de ponta a ponta,
e análise de dependências da prévia (sem `package.json`).
**O sistema ainda não está pronto para produção:** as pendências críticas acima precisam ser feitas e testadas.
