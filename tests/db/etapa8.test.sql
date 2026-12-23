-- Testes da Etapa 8: painel com dono e funcionário, registro de alterações, fluxo de pedidos e provas.

\set dono '''d0d0d0d0-0000-4000-8000-0000000000d0'''
\set func '''f0f0f0f0-0000-4000-8000-0000000000f0'''
\set cli  '''c1c1c1c1-0000-4000-8000-0000000000c1'''

begin;
insert into auth.users (id, email) values
  (:dono, 'dono@exemplo.com'), (:func, 'func@exemplo.com'), (:cli, 'cliente8@exemplo.com');
insert into public.user_roles (user_id, role) values (:dono, 'admin'), (:func, 'catalogo');
create temp table _o as select public.create_order(null, jsonb_build_object(
  'idempotency_key', 'etapa8-pedido-entrega',
  'customer', jsonb_build_object('name', 'Cliente Oito', 'email', 'oito@exemplo.com', 'phone', '51999990000'),
  'shipping_option_id', 'padrao', 'payment_method', 'pix',
  'address', jsonb_build_object('cep', '95680000', 'street', 'Rua A', 'number', '1', 'city', 'Canela', 'uf', 'RS'),
  'items', '[{"product":"pocky-morango","quantity":1}]'::jsonb)) ->> 'code' as code;
insert into _o select public.create_order(null, jsonb_build_object(
  'idempotency_key', 'etapa8-pedido-retirada',
  'customer', jsonb_build_object('name', 'Cliente Oito', 'email', 'oito2@exemplo.com', 'phone', '51999990000'),
  'shipping_option_id', 'retirada-canela', 'payment_method', 'pix',
  'items', '[{"product":"pocky-morango","quantity":1}]'::jsonb)) ->> 'code';
grant select on _o to authenticated, anon;
select (select code from _o order by code limit 1) as entrega, (select code from _o order by code desc limit 1) as retirada \gset

-- ── Funcionário sem verificação em duas etapas ───────────────────────
select tests.as_user(:func, 'aal1');
select tests.ok(not public.is_staff() and public.staff_role() is null, 'funcionário só com senha: sem acesso ao painel');
select tests.throws($$insert into public.products (slug, name, country_id, category_id, price) values ('x-aal1', 'X', 'japao', 'snacks', 10)$$,
  '42501', 'funcionário só com senha: não cadastra produto');

-- ── Funcionário (catálogo) ────────────────────────────────────────────
select tests.as_user(:func, 'aal2');
select tests.ok(public.staff_role() = 'catalogo' and public.is_staff() and not public.is_admin(), 'funcionário: papel catálogo, não é dono');
select tests.ok((select count(*) from public.products) = 31, 'funcionário: vê todos os produtos, inclusive despublicados');
select tests.ok(tests.affected($$insert into public.products (slug, name, country_id, category_id, price, active) values ('novo-func', 'Novo do funcionário', 'japao', 'snacks', 19.90, true) returning 1$$) = 1,
  'funcionário: cadastra produto');
select tests.ok((select not active from public.products where slug = 'novo-func'), 'funcionário: produto novo nasce despublicado (espera o dono)');
select tests.ok(tests.affected($$update public.products set name = 'Pocky Morango 41g', stock = 55, description = 'Nova descrição' where slug = 'pocky-morango' returning 1$$) = 1,
  'funcionário: edita nome, descrição e estoque');
select tests.throws($$update public.products set price = 1 where slug = 'pocky-morango'$$, '42501', 'funcionário: não muda preço');
select tests.throws($$update public.products set promo_price = 1 where slug = 'pocky-morango'$$, '42501', 'funcionário: não muda promoção');
select tests.throws($$update public.products set active = true where slug = 'novo-func'$$, '42501', 'funcionário: não publica produto');
select tests.throws($$update public.products set active = false where slug = 'pocky-morango'$$, '42501', 'funcionário: não despublica produto');
select tests.throws($$update public.products set is_adult = true where slug = 'pocky-morango'$$, '42501', 'funcionário: não muda marcação +18');
select tests.ok(tests.affected($$delete from public.products where slug = 'novo-func' returning 1$$) = 0, 'funcionário: não exclui produto');
select tests.ok(tests.affected($$insert into public.countries (id, name, flag_code) values ('vietna', 'Vietnã', 'vn') returning 1$$) = 1, 'funcionário: cria país');
select tests.ok(tests.affected($$insert into public.categories (id, name, group_id) values ('balas-teste', 'Balas teste', 'doces') returning 1$$) = 1, 'funcionário: cria categoria');
select tests.ok(tests.affected($$update public.categories set name = 'Balas' where id = 'balas-teste' returning 1$$) = 1, 'funcionário: edita categoria');
select tests.throws($$update public.categories set is_adult = true where id = 'balas-teste'$$, '42501', 'funcionário: não muda categoria +18');
select tests.ok(tests.affected($$delete from public.categories where id = 'balas-teste' returning 1$$) = 0, 'funcionário: não exclui categoria');
select tests.ok(tests.affected($$insert into storage.objects (bucket_id, name) values ('product-images', 'produtos/func.jpg') returning 1$$) = 1, 'funcionário: envia foto de produto');
select tests.throws($$insert into storage.objects (bucket_id, name) values ('delivery-proofs', 'orders/x/y.jpg')$$, '42501', 'funcionário: não envia comprovante de entrega');
select tests.ok((select count(*) from public.orders) = 0, 'funcionário: não vê pedidos');
select tests.ok((select count(*) from public.customers where id <> auth.uid()) = 0, 'funcionário: não vê outros clientes (só o próprio perfil)');
select tests.ok((select count(*) from public.payments) = 0, 'funcionário: não vê pagamentos');
select tests.ok((select count(*) from public.audit_log) = 0, 'funcionário: não vê o registro de alterações');
select tests.ok(tests.affected($$update public.settings set sells_alcohol = true returning 1$$) = 0, 'funcionário: não muda configurações');
select tests.throws($$select public.admin_set_order_status((select id from public.orders limit 1), 'aprovado', 'x')$$, '42501', 'funcionário: não muda status de pedido');
select tests.throws($$select * from public.admin_list_staff()$$, '42501', 'funcionário: não lista a equipe');
select tests.throws($$select public.admin_set_role('func@exemplo.com', 'admin')$$, '42501', 'funcionário: não se promove a dono');
select tests.throws($$insert into public.user_roles (user_id, role) values (auth.uid(), 'admin')$$, '42501', 'funcionário: não grava papéis direto');
select tests.ok((select public.admin_dashboard() ? 'low_stock' and not (public.admin_dashboard() ? 'revenue_30d')), 'funcionário: resumo só do catálogo, sem vendas');

-- ── Cliente ───────────────────────────────────────────────────────────
select tests.as_user(:cli, 'aal2');
select tests.ok(not public.is_staff(), 'cliente: não é equipe');
select tests.throws($$select public.admin_dashboard()$$, '42501', 'cliente: não vê o resumo do painel');
select tests.throws($$select public.admin_set_role('cliente8@exemplo.com', 'admin')$$, '42501', 'cliente: não se dá acesso');
select tests.ok((select count(*) from storage.objects where bucket_id = 'delivery-proofs') = 0, 'cliente: não vê comprovantes');

-- ── Dono ──────────────────────────────────────────────────────────────
select tests.as_user(:dono, 'aal2');
select tests.ok(public.staff_role() = 'admin', 'dono: papel admin');
select tests.ok((select count(*) from public.audit_log where user_id = :func and entity = 'products' and changes ? 'stock'
                 and changes -> 'stock' ->> 1 = '55') = 1, 'registro: mostra que o funcionário mudou o estoque para 55');
select tests.ok((select count(*) from public.audit_log where user_id = :func and action = 'criou' and label = 'Novo do funcionário') = 1,
  'registro: mostra o produto criado pelo funcionário');
select tests.ok((select user_email from public.audit_log where user_id = :func limit 1) = 'func@exemplo.com', 'registro: guarda o e-mail de quem alterou');
select tests.ok(tests.affected($$update public.products set price = 21.90, active = true where slug = 'novo-func' returning 1$$) = 1, 'dono: confere preço e publica');
select tests.ok((select count(*) from public.admin_list_staff()) = 2, 'dono: lista a equipe');
select tests.ok((public.admin_set_role('cliente8@exemplo.com', 'catalogo') ->> 'role') = 'catalogo', 'dono: dá acesso de funcionário por e-mail');
select tests.ok((public.admin_set_role('cliente8@exemplo.com', 'admin') ->> 'role') = 'admin'
            and (select count(*) from public.user_roles where user_id = :cli) = 1, 'dono: troca o papel (uma pessoa, um papel)');
select public.admin_remove_role(:cli);
select tests.ok((select count(*) from public.user_roles where user_id = :cli) = 0, 'dono: remove acesso');
select tests.ok((select count(*) from public.audit_log where entity = 'user_roles') >= 3, 'registro: mudanças de acesso ficam registradas');
create function pg_temp.reason(cmd text) returns text language plpgsql as $$
begin
  execute cmd;
  return 'ok';
exception when sqlstate 'P0001' then
  return sqlerrm;
end $$;
select tests.ok(pg_temp.reason($$select public.admin_remove_role(auth.uid())$$) = 'cannot_change_self', 'dono: não tira o próprio acesso');
select tests.ok(pg_temp.reason($$select public.admin_set_role('dono@exemplo.com', 'catalogo')$$) = 'cannot_change_self', 'dono: não se rebaixa');
select tests.ok(pg_temp.reason($$select public.admin_set_role('ninguem@exemplo.com', 'catalogo')$$) = 'user_not_found', 'dono: e-mail sem conta é avisado');

-- Fluxo do pedido com entrega.
select tests.ok(pg_temp.reason(format($$select public.admin_set_order_status((select id from public.orders where code = %L), 'aprovado')$$, :'entrega')) = 'note_required',
  'aprovar sem Mercado Pago exige observação');
select tests.ok(pg_temp.reason(format($$select public.admin_set_order_status((select id from public.orders where code = %L), 'enviado', 'x', 'BR1234567')$$, :'entrega')) = 'invalid_transition',
  'não pula de aguardando para enviado');
select tests.ok((select public.admin_set_order_status(id, 'aprovado', 'Pix recebido no balcão') ->> 'status' from public.orders where code = :'entrega') = 'aprovado',
  'dono aprova com observação');
select tests.ok((select note = 'Pix recebido no balcão' and source = 'admin' from public.order_status_history h join public.orders o on o.id = h.order_id
                 where o.code = :'entrega' and h.to_status = 'aprovado'), 'observação e autor no histórico');
select tests.ok(pg_temp.reason(format($$select public.admin_set_order_status((select id from public.orders where code = %L), 'enviado')$$, :'entrega')) = 'tracking_required',
  'enviado exige código de rastreio');
select tests.ok((select public.admin_set_order_status(id, 'enviado', null, 'BR123456789BR', 'Correios') ->> 'status' from public.orders where code = :'entrega') = 'enviado',
  'enviado com rastreio');
select tests.ok((select shipped_at is not null and tracking_code = 'BR123456789BR' and carrier = 'Correios' from public.orders where code = :'entrega'),
  'guarda rastreio, transportadora e data de envio');
select tests.ok((select public.admin_set_order_status(id, 'entregue') ->> 'status' from public.orders where code = :'entrega') = 'entregue', 'marca entregue');
select tests.ok((select delivered_at is not null from public.orders where code = :'entrega'), 'guarda a data de entrega');
select tests.ok(pg_temp.reason(format($$select public.admin_set_order_status((select id from public.orders where code = %L), 'cancelado', 'tentativa')$$, :'entrega')) = 'invalid_transition',
  'pedido entregue não volta a ser cancelado');
select tests.ok(tests.affected(format($$update public.orders set delivery_note = 'Entregue ao porteiro', delivery_proof_path = 'orders/%s/foto.jpg' where code = %L returning 1$$,
  (select id from public.orders where code = :'entrega'), :'entrega')) = 1, 'dono registra observação e comprovante de entrega');
select tests.ok(tests.affected($$insert into storage.objects (bucket_id, name) values ('delivery-proofs', 'orders/x/foto.jpg') returning 1$$) = 1, 'dono envia comprovante');
select tests.throws(format($$update public.orders set total = 1 where code = %L$$, :'entrega'), '42501', 'dono não altera valores do pedido');
select tests.throws(format($$update public.orders set contact_email = 'outro@exemplo.com' where code = %L$$, :'entrega'), '42501', 'dono não altera dados do cliente no pedido');
select tests.throws(format($$update public.orders set status = 'cancelado' where code = %L$$, :'entrega'), '42501', 'status só muda pela função (com histórico)');

-- Retirada na loja.
select public.admin_set_order_status(id, 'aprovado', 'Pago no balcão') from public.orders where code = :'retirada';
select tests.ok(pg_temp.reason(format($$select public.admin_set_order_status((select id from public.orders where code = %L), 'enviado', null, 'BR1234567')$$, :'retirada')) = 'invalid_transition',
  'retirada não é "enviada"');
select tests.ok(pg_temp.reason(format($$select public.admin_set_order_status((select id from public.orders where code = %L), 'entregue')$$, :'retirada')) = 'receiver_required',
  'retirada exige o nome de quem retirou');
select tests.ok((select public.admin_set_order_status(id, 'entregue', 'Documento conferido', null, null, 'Maria Silva') ->> 'status' from public.orders where code = :'retirada') = 'entregue',
  'retirada registrada com quem retirou');
select tests.ok((select received_by = 'Maria Silva' from public.orders where code = :'retirada'), 'guarda quem retirou');

-- Disputa no Mercado Pago.
select tests.as_superuser();
select public.apply_payment((select code from _o order by code limit 1), jsonb_build_object('id', '8001', 'status', 'in_mediation',
  'transaction_amount', 41.80, 'currency_id', 'BRL', 'payment_type_id', 'credit_card'));
select tests.ok((select payment_issue = 'em_disputa' from public.orders where code = :'entrega'), 'reclamação aberta no Mercado Pago vira alerta "em disputa"');
select tests.as_user(:dono, 'aal2');
select tests.ok(tests.affected(format($$update public.orders set payment_issue = null where code = %L returning 1$$, :'entrega')) = 1, 'dono resolve o alerta');
select tests.ok((select public.admin_dashboard() ? 'revenue_30d' and jsonb_array_length(public.admin_dashboard() -> 'daily') = 14), 'dono: resumo com vendas dos últimos 14 dias');
rollback;
