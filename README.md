# Insanity Store — e-commerce

Loja online da Insanity Store (@insanitystorebr): doces, snacks e bebidas importadas,
com lojas físicas em Canela e Igrejinha (RS).

O projeto está saindo da prévia aprovada (dados no navegador) para o sistema real
(Supabase + Mercado Pago), em etapas. Plano e situação de cada etapa: [docs/etapas.md](docs/etapas.md).

> **Situação atual (Etapa 2):** o site lê produtos, preços, estoque e configurações do
> Supabase. Os produtos ainda são **dados de demonstração** (`is_demo`). Ainda não dá para
> fechar pedidos (Etapa 4) nem pagar (Etapa 5), e o painel admin aguarda o login seguro
> (Etapa 3). Não use como loja real.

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
npm run build:single   # gera dist-single/index.html (arquivo único; precisa de internet para os dados)
```

Painel administrativo: `/admin` (por enquanto só mostra um aviso; volta na Etapa 3).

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
  pages/       Home, Catálogo, Produto, Países, Favoritos, Carrinho, Checkout (6 etapas), Login, Institucionais
  services/    repository.js (consultas ao Supabase), storage.js (localStorage), paymentService.js (Mercado Pago)
  styles/      fonts.css, global.css, admin.css
supabase/
  migrations/  Esquema do banco, regras de acesso (RLS), segurança e bucket de fotos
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
4. Crie o primeiro admin: cadastre-se pelo painel (Authentication → Users → Add user) e,
   no SQL Editor, rode:
   ```sql
   insert into public.user_roles (user_id, role)
   select id, 'admin' from auth.users where email = 'EMAIL_DO_ADMIN';
   ```
   O papel admin só vale com verificação em duas etapas (aplicativo autenticador): sem ela,
   a conta funciona como cliente comum. O cadastro do autenticador entra no painel (Etapa 3).

## Segredos

Nenhuma chave vai para o código. Use `.env` (ignorado pelo Git) no seu computador e as
variáveis de ambiente da Vercel e do Supabase em produção. A chave `service_role`
ignora todas as regras de acesso: nunca a coloque no front-end.

## Conteúdo que depende da loja

WhatsApp, e-mail, políticas, termos, informações de entrega, CNPJ e o catálogo real
(o site não inventa esses dados). Lista completa em [docs/etapas.md](docs/etapas.md).
