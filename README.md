# Insanity Store — e-commerce

Loja online da Insanity Store (@insanitystorebr): doces, snacks e bebidas importadas,
com lojas físicas em Canela e Igrejinha (RS).

O projeto está saindo da prévia aprovada (dados no navegador) para o sistema real
(Supabase + Mercado Pago), em etapas. Plano e situação de cada etapa: [docs/etapas.md](docs/etapas.md).

> **Situação atual (Etapa 8; Etapa 5 aguardando a conta do Mercado Pago):** o site lê produtos, preços, estoque e configurações do
> Supabase; clientes criam conta e usam "Minha conta"; o checkout registra pedidos pelo
> servidor (preço e frete recalculados no banco, estoque reservado, expiração) e leva ao
> **Mercado Pago (Checkout Pro)** para pagar. O pagamento só funciona depois de cadastrar as
> chaves do Mercado Pago no Supabase ([passo a passo](docs/etapa-5-pagamentos.md)). O frete
> ainda é por tabela fixa (Etapa 6). O painel admin funciona ligado ao banco, com acesso de
> dono e de funcionário do catálogo, ambos com verificação em duas etapas
> ([detalhes](docs/etapa-8-painel.md)). Produtos ainda são **dados de demonstração**
> (`is_demo`). Não use como loja real.

## Rodar o site

Crie o arquivo `.env.local` (fica fora do Git) com os dados públicos do projeto Supabase,
em **Project Settings → API Keys** (use a chave *Publishable*, `sb_publishable_...`):

```bash
VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

```bash
npm install
npm run dev            # desenvolvimento
npm run build          # gera dist/ (hospedagem estática: Vercel, Netlify, etc.)
npm run build:single   # gera dist-single/index.html (prévia em arquivo único; o catálogo abre sem internet)
```

Área do cliente: `/entrar` e `/conta`. Painel administrativo: `/admin` (login com e-mail,
senha e código do app autenticador). O dono libera outros acessos em `/admin/equipe`.

## Publicar na Vercel

1. Importe o repositório na Vercel (o `vercel.json` já define build, pasta `dist` e rotas).
2. Em **Settings → Environment Variables**, crie `VITE_SUPABASE_URL` e
   `VITE_SUPABASE_PUBLISHABLE_KEY` (Production e Preview).
3. Nunca cadastre a chave `service_role` em variável `VITE_`: tudo que começa com `VITE_`
   vai para o navegador.

## Estrutura

```
src/
  admin/       Dashboard, produtos (CRUD + fotos), pedidos, categorias e países, estoque, configurações
  assets/      Fotos de produtos (recortes do Instagram da loja)
  components/  Header, CartDrawer, ProductCard, ProductImage, Flag, Carousel, Footer...
  context/     StoreContext (estrutura da loja), CartContext (carrinho conferido no banco + idade), Favorites, Auth, Toast
  data/        images.js (fotos locais dos produtos de demonstração)
  hooks/       useQuery e useProducts (dados do banco), useLocalStorage, useReveal
  lib/         supabase.js (cliente com a chave publicável)
  layouts/     StoreLayout, AdminLayout (rota protegida)
  pages/       Home, Catálogo, Produto, Países, Favoritos, Carrinho, Checkout (6 etapas), Acompanhar pedido, Login, Minha conta, Nova senha, Institucionais
  services/    repository.js (catálogo), account.js (perfil, endereços, pedidos do cliente), orders.js (criar e acompanhar pedido), storage.js, paymentService.js
  styles/      fonts.css, global.css, admin.css
supabase/
  migrations/  Esquema do banco, regras de acesso (RLS), segurança e bucket de fotos
  functions/   Edge Functions: create-order (criar pedido), order-payment (pagar no Mercado Pago),
               mp-webhook (avisos de pagamento, assinatura conferida), _shared (Mercado Pago)
  seed.sql     Estrutura da loja + dados de demonstração (is_demo = true)
  scripts/     remove-demo.sql: apaga os dados de demonstração antes de abrir ao público
tests/db/      Testes do banco (regras de dados, permissões e gatilhos)
scripts/       Envio das fotos de demonstração para o Supabase Storage
docs/          Etapas, decisões e auditoria de segurança
```

## Stack

React 18 · React Router · Lucide React · CSS puro · fontes self-hosted (@fontsource) ·
Supabase (Postgres, Auth, Storage, RLS, Edge Functions) · Mercado Pago Checkout Pro (Etapa 5)

## Testes do banco

Precisa de PostgreSQL 16+ instalado (só os binários; o script cria um banco temporário).
Linux ou macOS; no Windows, use o WSL.

```bash
npm install
npm run test:db
```

## Colocar o banco no Supabase

> O projeto `insanity-store` (São Paulo) já existe, com migrations e seed aplicados. Os passos
> abaixo servem para recriar o banco ou montar outro ambiente. Para conferir a segurança do projeto,
> rode `tests/db/verificar-servidor.sql` no SQL Editor (não grava nada; todas as linhas devem dar OK).

1. Crie o projeto no [painel do Supabase](https://supabase.com/dashboard) (região São Paulo).
2. Ligue este repositório ao projeto e aplique as migrations, o seed e as regras de login:
   ```bash
   npx supabase login
   npx supabase link --project-ref SEU_PROJECT_REF
   npx supabase db push --include-seed
   npx supabase config push   # regras de login: senha, confirmação de e-mail, MFA
   ```
   Sem a CLI, ajuste no painel: **Authentication → Sign In / Providers → Email** (confirmar e-mail
   ligado, senha mínima 8 com letras e números) e **Authentication → Multi-Factor** (TOTP ligado).
3. Envie as fotos de demonstração: copie `.env.example` para `.env`, preencha e rode
   `npm run seed:images`.
4. Configure o login em **Authentication → URL Configuration**: *Site URL* com o endereço
   da loja e, em *Redirect URLs*, `https://SEU-DOMINIO/**` e `http://localhost:5173/**`
   (links de confirmação de e-mail e de nova senha). Para clientes receberem esses e-mails,
   configure um SMTP próprio em **Authentication → Emails → SMTP** (ex.: Resend): o envio
   padrão do Supabase só entrega para membros da equipe do projeto.
5. Crie o primeiro admin: crie a conta pelo site (`/entrar` → Criar conta) e, no SQL Editor, rode:
   ```sql
   insert into public.user_roles (user_id, role)
   select id, 'admin' from auth.users where email = 'EMAIL_DO_ADMIN';
   ```
   O papel admin só vale com verificação em duas etapas: no primeiro acesso a `/admin`, o site
   mostra um QR code para cadastrar o app autenticador (Google Authenticator, Authy etc.).
   Sem o código do app, a conta funciona como cliente comum, mesmo com a senha certa.
   Os próximos acessos (outro dono ou funcionário do catálogo) o próprio dono libera pelo
   painel, em **Equipe e acessos**, sem SQL.
   Se o celular for perdido, apague o fator em **Authentication → Users → (usuário) → MFA**
   e cadastre de novo no próximo acesso.

## Segredos

Nenhuma chave vai para o código. Use `.env` (ignorado pelo Git) no seu computador e as
variáveis de ambiente da Vercel e do Supabase em produção. A chave `service_role`
ignora todas as regras de acesso: nunca a coloque no front-end.

Segredos das Edge Functions (Supabase → Edge Functions → Secrets): `MP_ACCESS_TOKEN`,
`MP_WEBHOOK_SECRET`, `SITE_URL` e, opcionais, `ALLOWED_ORIGINS` e `MP_STATEMENT_DESCRIPTOR`.
O Access Token do Mercado Pago fica só lá, nunca no site.

## Conteúdo que depende da loja

WhatsApp, e-mail, políticas, termos, informações de entrega, CNPJ e o catálogo real
(o site não inventa esses dados). Lista completa em [docs/etapas.md](docs/etapas.md).
