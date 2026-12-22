# Etapa 3 · Contas de clientes e painel com login seguro

## O que mudou

| Antes | Agora |
|---|---|
| "Entrar" só guardava nome e e-mail no navegador | Supabase Auth: criar conta, entrar, sair, esqueci a senha e nova senha |
| Sem área do cliente | `/conta`: pedidos com status e itens, dados pessoais, endereços (padrão, editar, remover) e troca de senha |
| Checkout em branco | Checkout já preenchido com nome, e-mail, telefone e nascimento da conta |
| Painel com usuário e senha fixos no código (`admin`/`demo123`) | Removido. Acesso com e-mail, senha e código de app autenticador (MFA); o banco confere papel e MFA |
| Funções privilegiadas no schema exposto pela API | Movidas para o schema `private`; as de `public` viram atalhos sem privilégio |
| Datas de aceite (LGPD e ofertas) gravadas pelo navegador | Gravadas pelo servidor; versão da política vem das configurações |
| Painel no mesmo arquivo do site | Painel carregado só ao abrir `/admin` |

## Como funciona

- `src/context/AuthContext.jsx`: sessão do Supabase, perfil, mensagens de erro em português,
  regra de senha (8+ caracteres, letras e números) e funções de MFA (cadastrar app, verificar).
- `src/services/account.js`: perfil, endereços e pedidos do cliente (sempre filtrados pelo id;
  o RLS garante o mesmo no banco).
- Painel: a tela abre só com papel admin **e** sessão verificada em duas etapas (`aal2`),
  confirmado pela função `is_admin()` do banco. Esconder a tela é conforto; a proteção é o RLS.
- Verificação em duas etapas: se a internet trocar de endereço entre pedir e confirmar o código
  (comum no 4G), o site tenta de novo automaticamente uma vez.
- Cadastro: o navegador só informa se as caixas foram marcadas. Com `settings.privacy_policy_version`
  vazia (texto oficial ainda não publicado), o cadastro não pede nem registra aceite da política.
- Destino depois do login (`?voltar=`) aceita só caminhos internos (evita redirecionar para outro site).

### Banco (migration `20261222130000_contas.sql`)

- `settings.privacy_policy_version`.
- `handle_new_user()` registra ofertas e política com a data do servidor.
- Gatilho `customers_consent_guard`: datas de aceite são sempre do servidor; só aceita a versão vigente.
- O cliente perde a permissão de gravar `privacy_accepted_at` e `marketing_opt_in_at` direto.
- Schema `private` com `is_admin`, `alcohol_sales_enabled` e `category_is_adult` (security definer).

## Testes

- Banco local: `npm run test:db` (inclui `tests/db/etapa3.test.sql`, 13 testes novos).
- Projeto real: `tests/db/verificar-servidor.sql`, 19 de 19 OK (2 verificações novas).
- Navegador contra o projeto real, com contas de teste (`@example.com`): 34 de 34 OK, entre eles:
  - cliente: login, Minha conta, dados, endereços, senha fraca recusada, checkout preenchido;
  - API com o token do cliente: não altera preço, não vira admin, não lê dados nem pedidos de
    outros, não falsifica data de aceite;
  - admin só com senha: `is_admin()` falso e sem acesso a dados de clientes;
  - admin com código: QR gerado localmente, código errado recusado, entra no painel, `is_admin()`
    verdadeiro; segundo acesso pede só o código.
- O site não contém mais nenhuma senha ou usuário fixo.

## Configuração pendente (painel do Supabase)

1. **Authentication → URL Configuration:** Site URL e Redirect URLs (ver README).
2. **Authentication → Emails → SMTP:** serviço de e-mail próprio (ex.: Resend). Sem isso, e-mails
   de confirmação e de nova senha só chegam para membros da equipe do Supabase.
3. **Authentication → Sign In / Providers → Email:** confirmar e-mail ligado; senha mínima 8,
   com letras e números.
4. **Authentication → Multi-Factor:** TOTP ligado (já vem ligado; confirmado pelos testes).
5. Proteção contra senhas vazadas: só no plano pago do Supabase.

## Observações

- Pedidos feitos sem conta não aparecem em "Minha conta" (são acompanhados pelo link da compra).
  Ligar pedidos antigos à conta pelo e-mail pode entrar na Etapa 4.
- "Excluir minha conta" e "baixar meus dados" (LGPD) entram na Etapa 9.
- As contas de teste `e2e-…@example.com` e os pedidos de teste (IS-1043 e IS-1044, marcados como
  demonstração) serão apagados com aprovação do dono; os números de pedido seguem a partir daí.
