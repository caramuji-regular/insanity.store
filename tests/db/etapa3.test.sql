-- Testes da Etapa 3: contas de clientes, consentimentos e funções privilegiadas.

\set cli '''33333333-3333-3333-3333-333333333333'''
\set cli2 '''44444444-4444-4444-4444-444444444444'''

-- Sem versão da política configurada: o aceite não é registrado (não existe texto oficial).
begin;
insert into auth.users (id, email, raw_user_meta_data) values
  (:cli, 'c3@exemplo.com', '{"full_name":"Cliente Três","privacy_accepted":true,"marketing_opt_in":true}');
select tests.ok((select privacy_policy_version is null and privacy_accepted_at is null from public.customers where id = :cli),
  'cadastro sem política publicada: aceite não é registrado');
select tests.ok((select marketing_opt_in and marketing_opt_in_at is not null from public.customers where id = :cli),
  'cadastro: aceite de ofertas gravado com data do servidor');
rollback;

-- Com versão configurada: versão vem do servidor, nunca do navegador.
begin;
update public.settings set privacy_policy_version = '2027-01';
insert into auth.users (id, email, raw_user_meta_data) values
  (:cli, 'c3@exemplo.com', '{"full_name":"Cliente Três","privacy_accepted":true,"privacy_policy_version":"falsa"}'),
  (:cli2, 'c4@exemplo.com', '{"full_name":"Cliente Quatro"}');
select tests.ok((select privacy_policy_version = '2027-01' and privacy_accepted_at is not null from public.customers where id = :cli),
  'cadastro: versão aceita é a configurada, não a enviada');
select tests.ok((select privacy_policy_version is null and not marketing_opt_in from public.customers where id = :cli2),
  'cadastro sem marcar as caixas: nada é registrado');

-- Cliente não falsifica datas nem versões.
select tests.as_user(:cli2);
select tests.throws($$update public.customers set privacy_accepted_at = '2000-01-01' where id = auth.uid()$$, '42501',
  'cliente não grava a data do aceite à mão');
select tests.throws($$update public.customers set marketing_opt_in_at = '2000-01-01' where id = auth.uid()$$, '42501',
  'cliente não grava a data das ofertas à mão');
select tests.throws($$update public.customers set privacy_policy_version = '1999' where id = auth.uid()$$, '22023',
  'cliente só aceita a versão vigente da política');
update public.customers set privacy_policy_version = '2027-01', marketing_opt_in = true, full_name = 'Quatro' where id = auth.uid();
select tests.as_superuser();
select tests.ok((select privacy_accepted_at is not null and marketing_opt_in_at is not null and full_name = 'Quatro'
                 from public.customers where id = :cli2),
  'cliente aceita a política vigente e as ofertas: datas do servidor');
rollback;

-- Funções privilegiadas ficam fora do schema exposto pela API.
select tests.ok(not exists (
  select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prosecdef
    and p.proname in ('is_admin', 'alcohol_sales_enabled', 'category_is_adult')),
  'is_admin, alcohol_sales_enabled e category_is_adult em public não são security definer');
select tests.ok((select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                 where n.nspname = 'private' and p.prosecdef
                   and p.proname in ('is_admin', 'alcohol_sales_enabled', 'category_is_adult')) = 3,
  'as três funções privilegiadas estão no schema private');

-- As regras continuam valendo com os atalhos.
begin;
insert into auth.users (id, email) values (:cli, 'c3@exemplo.com');
insert into public.user_roles (user_id, role) values (:cli, 'admin');
select tests.as_user(:cli, 'aal1');
select tests.ok(not public.is_admin(), 'admin sem MFA continua sem poder de admin');
select tests.as_user(:cli, 'aal2');
select tests.ok(public.is_admin(), 'admin com MFA continua admin');
select tests.as_anon();
select tests.ok((select count(*) from public.products) = 26, 'visitante: catálogo continua sem os +18');
select tests.as_superuser();
rollback;
