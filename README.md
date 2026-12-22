# Insanity Store — e-commerce

Loja online da Insanity Store (@insanitystorebr): doces, snacks e bebidas importadas,
com lojas físicas em Canela e Igrejinha (RS).

O projeto está saindo da prévia aprovada (dados no navegador) para o sistema real
(Supabase + Mercado Pago), em etapas. Plano e situação de cada etapa: [docs/etapas.md](docs/etapas.md).

> **Situação atual:** o site ainda é a prévia. Produtos, preços, estoques e pedidos são
> **dados de demonstração** guardados no navegador, e o login do painel é de demonstração.
> Não use como loja real. O banco de dados (Etapa 1) está pronto e testado, mas o site
> ainda não está ligado a ele (Etapa 2).

## Rodar o site

```bash
npm install
npm run dev            # desenvolvimento
npm run build          # gera dist/ (hospedagem estática: Vercel, Netlify, etc.)
npm run build:single   # gera dist-single/index.html (arquivo único para compartilhar a prévia)
```

Painel administrativo da prévia: `#/admin` (acesso de demonstração, removido na Etapa 3).

## Estrutura

```
src/
  admin/       Dashboard, produtos (CRUD + fotos), pedidos, categorias e países, estoque, configurações
  assets/      Fotos de produtos (recortes do Instagram da loja)
  components/  Header, CartDrawer, ProductCard, ProductImage, Flag, Carousel, Footer...
  context/     StoreContext (dados), CartContext (carrinho + verificação de idade), Favorites, Auth, Toast
  data/        seed.js (dados de demonstração), images.js
  hooks/       useLocalStorage, useReveal (animações de entrada)
  layouts/     StoreLayout, AdminLayout (rota protegida)
  pages/       Home, Catálogo, Produto, Países, Favoritos, Carrinho, Checkout (6 etapas), Login, Institucionais
  services/    storage.js, repository.js (ponto de troca para Supabase), paymentService.js (Mercado Pago)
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
