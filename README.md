# Insanity Store — e-commerce

Loja online da Insanity Store (@insanitystorebr): doces, snacks e bebidas importadas,
com lojas físicas em Canela e Igrejinha (RS).

Este repositório está sendo montado em etapas a partir da prévia aprovada.
Plano completo e situação de cada etapa: [docs/etapas.md](docs/etapas.md).

## O que já existe

| Pasta | Conteúdo |
|---|---|
| `supabase/migrations/` | Esquema do banco, regras de acesso (RLS) e bucket de fotos |
| `supabase/seed.sql` | Estrutura da loja + dados de demonstração da prévia (`is_demo = true`) |
| `supabase/seed-images/` | Fotos de demonstração extraídas da prévia |
| `supabase/scripts/remove-demo.sql` | Apaga os dados de demonstração antes de abrir ao público |
| `tests/db/` | Testes do banco (regras de dados, permissões e gatilhos) |
| `docs/` | Decisões de cada etapa e [auditoria de segurança](docs/seguranca.md) |

O site (React + Vite) entra na Etapa 2, a partir do código-fonte da prévia.

## Rodar os testes do banco

Precisa de PostgreSQL 16+ instalado (só os binários; o script cria um banco temporário).

```bash
npm install
npm run test:db
```

## Colocar o banco no Supabase

1. Crie o projeto no [painel do Supabase](https://supabase.com/dashboard) (região São Paulo).
2. Ligue este repositório ao projeto e aplique as migrations e o seed:
   ```bash
   npx supabase login
   npx supabase link --project-ref SEU_PROJECT_REF
   npx supabase db push --include-seed
   npx supabase config push   # regras de login: senha, confirmação de e-mail, MFA
   ```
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
