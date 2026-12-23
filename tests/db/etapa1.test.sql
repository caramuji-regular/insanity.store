-- Testes da Etapa 1: regras do banco, permissões (RLS) e gatilhos.
-- Cada bloco roda numa transação desfeita no fim (rollback).

\set cliente_a '''aaaaaaaa-0000-4000-8000-00000000000a'''
\set cliente_b '''bbbbbbbb-0000-4000-8000-00000000000b'''
\set admin     '''cccccccc-0000-4000-8000-00000000000c'''

-- ── Seed ─────────────────────────────────────────────────────────────
select tests.ok((select count(*) from public.products) = 31, 'seed: 31 produtos');
select tests.ok((select count(*) from public.products where not is_demo) = 0, 'seed: todos os produtos marcados como demo');
select tests.ok((select count(*) from public.categories) = 19, 'seed: 19 categorias');
select tests.ok((select count(*) from public.countries) = 13, 'seed: 13 países');
select tests.ok((select count(*) from public.product_images) = 19, 'seed: 19 fotos vinculadas');
select tests.ok((select count(*) from public.orders where is_demo) = 6, 'seed: 6 pedidos demo');
select tests.ok((select count(*) from public.order_status_history) = 6, 'seed: histórico criado para cada pedido');
select tests.ok((select total from public.orders where code = 'IS-1042') = 154.30, 'seed: total do IS-1042 = 129,40 + 24,90');
select tests.ok((select units_sold from public.products where slug = 'monster-mango-loco') = 6, 'vendidos: pedido em preparação conta');
select tests.ok((select units_sold from public.products where slug = 'toxic-waste-nuclear') = 0, 'vendidos: pedido aguardando não conta');
select tests.ok((select units_sold from public.products where slug = 'pringles-jamon') = 0, 'vendidos: pedido cancelado não conta');
select tests.ok(not (select sells_alcohol from public.settings), 'configuração: venda de álcool começa desligada');

-- ── Regras de dados ──────────────────────────────────────────────────
begin;
select tests.throws($$update public.products set price = 0 where slug = 'pocky-morango'$$, '23514', 'preço precisa ser > 0');
select tests.throws($$update public.products set promo_price = price where slug = 'pocky-morango'$$, '23514', 'preço promocional precisa ser < preço');
select tests.throws($$update public.products set stock = -1 where slug = 'pocky-morango'$$, '23514', 'estoque não pode ser negativo');
select tests.throws($$update public.products set slug = 'Pocky Morango' where slug = 'pocky-morango'$$, '23514', 'slug só com minúsculas e hífens');
select tests.throws($$update public.products set weight_grams = 0 where slug = 'pocky-morango'$$, '23514', 'peso precisa ser > 0');
select tests.ok(tests.affected($$update public.products set weight_grams = 41, length_cm = 15, width_cm = 4, height_cm = 2 where slug = 'pocky-morango' returning 1$$) = 1, 'peso e dimensões aceitos no cadastro');
select tests.throws($$update public.orders set status = 'pago' where code = 'IS-1042'$$, '22P02', 'status fora da lista é recusado');
select tests.throws($$update public.orders set total = 1 where code = 'IS-1042'$$, '23514', 'total = subtotal + frete');
select tests.throws($$update public.order_items set quantity = 0 where product_name = 'Pringles Sabor Jamón'$$, '23514', 'quantidade precisa ser > 0');
select tests.throws(array[
  $$update public.orders set subtotal = 10, total = 10 + shipping_price where code = 'IS-1042'$$,
  'set constraints all immediate'
], '23514', 'subtotal precisa bater com a soma dos itens');
select tests.throws(array[
  $$insert into public.orders (payment_method, contact_name, contact_email, contact_phone, shipping_name, subtotal, total)
    values ('pix', 'Teste', 'teste@exemplo.com', '51900000000', 'Retirada', 10, 10)$$,
  'set constraints all immediate'
], '23514', 'pedido sem itens é recusado');
select tests.throws($$insert into public.orders (payment_method, contact_name, contact_email, contact_phone, shipping_name, is_pickup, subtotal, total)
    values ('pix', 'Teste', 'teste@exemplo.com', '51900000000', 'Entrega', false, 10, 10)$$,
  '23514', 'entrega exige endereço');
select tests.throws($$update public.orders set contact_email = 'sem-arroba' where code = 'IS-1042'$$, '23514', 'e-mail inválido é recusado');
select tests.throws($$update public.orders set ship_uf = 'XX' where code = 'IS-1042'$$, '23514', 'UF inválida é recusada');
select tests.throws($$update public.orders set ship_cep = '9568000' where code = 'IS-1042'$$, '23514', 'CEP precisa ter 8 dígitos');
select tests.throws($$update public.orders set privacy_accepted_at = now() where code = 'IS-1042'$$, '23514', 'LGPD: aceite exige a versão da política');
select tests.throws($$update public.categories set group_id = 'nao-existe' where id = 'chocolates'$$, '23503', 'categoria precisa de grupo existente');
select tests.throws($$delete from public.categories where id = 'chocolates'$$, '23503', 'categoria com produtos não pode ser apagada');
rollback;

-- ── Visitante (sem login) ────────────────────────────────────────────
begin;
select tests.as_anon();
select tests.ok((select count(*) from public.products) = 26, 'visitante: vê 26 produtos (5 alcoólicos ocultos com a venda desligada)');
select tests.ok((select count(*) from public.product_images) = 14, 'visitante: fotos de produtos ocultos também somem');
select tests.ok((select count(*) from public.categories) = 19, 'visitante: lê categorias');
select tests.ok((select count(*) from public.shipping_options) = 4, 'visitante: lê opções de frete');
select tests.ok((select instagram_handle from public.settings) = '@insanitystorebr', 'visitante: lê configurações públicas');
select tests.throws($$select * from public.orders$$, '42501', 'visitante: não lê pedidos');
select tests.throws($$select * from public.customers$$, '42501', 'visitante: não lê clientes');
select tests.throws($$select * from public.addresses$$, '42501', 'visitante: não lê endereços');
select tests.throws($$insert into public.products (slug, name, country_id, category_id, price) values ('x', 'X', 'eua', 'balas', 1)$$, '42501', 'visitante: não cadastra produto');
select tests.throws($$update public.settings set sells_alcohol = true$$, '42501', 'visitante: não altera configurações');
select tests.throws($$insert into storage.objects (bucket_id, name) values ('product-images', 'x.jpg')$$, '42501', 'visitante: não envia foto');
rollback;

begin;
update public.settings set sells_alcohol = true;
update public.products set active = false where slug = 'pocky-morango';
select tests.as_anon();
select tests.ok((select count(*) from public.products) = 30, 'visitante: com álcool ligado vê os +18, e produto inativo some');
rollback;

-- ── Acompanhamento sem conta (código + token) ────────────────────────
select access_token as token_1042 from public.orders where code = 'IS-1042' \gset
begin;
select tests.as_anon();
select tests.ok(public.get_order_by_token('IS-1042', :'token_1042') ->> 'total' = '154.30', 'sem conta: código + token certo mostra o pedido');
select tests.ok(jsonb_array_length(public.get_order_by_token('IS-1042', :'token_1042') -> 'items') = 2, 'sem conta: mostra os itens');
select tests.ok(public.get_order_by_token('IS-1042', gen_random_uuid()) is null, 'sem conta: token errado não mostra nada');
select tests.ok(public.get_order_by_token('IS-1041', :'token_1042') is null, 'sem conta: token de outro pedido não serve');
rollback;

-- ── Clientes ─────────────────────────────────────────────────────────
begin;
insert into auth.users (id, email, raw_user_meta_data) values
  (:cliente_a, 'a@exemplo.com', '{"full_name": "Cliente A"}'),
  (:cliente_b, 'b@exemplo.com', '{"full_name": "Cliente B"}'),
  (:admin,     'admin@exemplo.com', '{}');
insert into public.user_roles (user_id, role) values (:admin, 'admin');
select tests.ok((select full_name from public.customers where id = :cliente_a) = 'Cliente A', 'cadastro no Auth cria o perfil do cliente');

-- Pedido do cliente A, gravado como o servidor (create-order) fará.
insert into public.orders (customer_id, payment_method, contact_name, contact_email, contact_phone, shipping_option_id, shipping_name, is_pickup, subtotal, shipping_price, total)
values (:cliente_a, 'pix', 'Cliente A', 'a@exemplo.com', '51900000000', 'retirada-canela', 'Retirar na loja — Canela', true, 33.80, 0, 33.80);
insert into public.order_items (order_id, product_id, product_name, unit_price, quantity)
select o.id, p.id, p.name, 16.90, 2 from public.orders o, public.products p
where o.customer_id = :cliente_a and p.slug = 'pocky-morango';
insert into public.addresses (customer_id, cep, street, number, city, uf) values
  (:cliente_b, '95680000', 'Rua B', '1', 'Canela', 'RS');

select tests.as_user(:cliente_a);
select tests.ok((select count(*) from public.orders) = 1, 'cliente: vê só o próprio pedido');
select tests.ok((select count(*) from public.order_items) = 1, 'cliente: vê só os itens do próprio pedido');
select tests.ok((select count(*) from public.order_status_history) = 1, 'cliente: vê o histórico do próprio pedido');
select tests.ok((select count(*) from public.customers) = 1, 'cliente: vê só o próprio perfil');
select tests.ok((select count(*) from public.addresses) = 0, 'cliente: não vê endereço de outro cliente');
select tests.ok(tests.affected($$insert into public.addresses (customer_id, cep, street, number, city, uf, is_default) values (auth.uid(), '95650000', 'Rua A', '10', 'Igrejinha', 'RS', true) returning 1$$) = 1, 'cliente: cadastra o próprio endereço');
select tests.throws($$insert into public.addresses (customer_id, cep, street, number, city, uf, is_default) values (auth.uid(), '95650000', 'Rua A2', '11', 'Igrejinha', 'RS', true)$$, '23505', 'cliente: só um endereço padrão');
select tests.throws($$insert into public.addresses (customer_id, cep, street, number, city, uf) values ('bbbbbbbb-0000-4000-8000-00000000000b', '95650000', 'Rua', '1', 'Igrejinha', 'RS')$$, '42501', 'cliente: não cadastra endereço para outro');
select tests.ok(tests.affected($$update public.customers set phone = '51911111111', marketing_opt_in = true returning 1$$) = 1, 'cliente: atualiza o próprio perfil e o aceite de ofertas');
select tests.ok(tests.affected($$update public.customers set phone = '0' where id = 'bbbbbbbb-0000-4000-8000-00000000000b' returning 1$$) = 0, 'cliente: não altera perfil de outro');
select tests.throws($$insert into public.orders (customer_id, payment_method, contact_name, contact_email, contact_phone, shipping_name, is_pickup, subtotal, total) values (auth.uid(), 'pix', 'A', 'a@exemplo.com', '1', 'Retirada', true, 0.01, 0.01)$$, '42501', 'cliente: não cria pedido direto no banco');
select tests.throws($$update public.orders set status = 'aprovado'$$, '42501', 'cliente: não muda status do próprio pedido');
select tests.throws($$select public.admin_set_order_status(id, 'aprovado', 'tentativa') from public.orders$$, '42501', 'cliente: não usa a função de status do dono');
select tests.ok(tests.affected($$update public.products set price = 0.01 returning 1$$) = 0, 'cliente: não altera produtos');
select tests.throws($$insert into public.user_roles (user_id, role) values (auth.uid(), 'admin')$$, '42501', 'cliente: não se promove a admin');
select tests.ok(not public.is_admin(), 'cliente: is_admin() = falso');
select tests.throws($$insert into storage.objects (bucket_id, name) values ('product-images', 'x.jpg')$$, '42501', 'cliente: não envia foto');

-- ── Admin ────────────────────────────────────────────────────────────
select tests.as_user(:admin, 'aal2');
select tests.ok(public.is_admin(), 'admin: is_admin() = verdadeiro');
select tests.ok((select count(*) from public.orders) = 7, 'admin: vê todos os pedidos');
select tests.ok((select count(*) from public.products) = 31, 'admin: vê todos os produtos, inclusive ocultos');
select tests.ok((select count(*) from public.customers) = 3, 'admin: vê todos os clientes');
select tests.ok((select public.admin_set_order_status(id, 'aprovado', 'Pix recebido no balcão') ->> 'status' from public.orders where code = 'IS-1042') = 'aprovado', 'admin: muda status (com observação)');
select tests.ok((select source = 'admin' and changed_by = 'cccccccc-0000-4000-8000-00000000000c' and from_status = 'aguardando'
  from public.order_status_history h join public.orders o on o.id = h.order_id
  where o.code = 'IS-1042' and h.to_status = 'aprovado'), 'admin: mudança gravada no histórico com autor');
select tests.ok((select units_sold from public.products where slug = 'toxic-waste-nuclear') = 2, 'vendidos: pedido aprovado passa a contar');
select tests.ok((select public.admin_set_order_status(id, 'cancelado', 'Cliente desistiu') ->> 'status' from public.orders where code = 'IS-1042') = 'cancelado', 'admin: cancela pedido (com motivo)');
select tests.ok((select units_sold from public.products where slug = 'toxic-waste-nuclear') = 0, 'vendidos: pedido cancelado deixa de contar');
select tests.ok(tests.affected($$update public.settings set sells_alcohol = true returning 1$$) = 1, 'admin: altera configurações');
select tests.ok(tests.affected($$insert into storage.objects (bucket_id, name) values ('product-images', 'produtos/x.jpg') returning 1$$) = 1, 'admin: envia foto');
select tests.throws($$insert into storage.objects (bucket_id, name) values ('outro-bucket', 'x.jpg')$$, '42501', 'admin: regra vale só para o bucket de fotos');

-- ── Origem informada pelo servidor (webhook) ─────────────────────────
select tests.as_superuser();
select set_config('app.status_source', 'webhook', true), set_config('app.status_note', 'pagamento 123', true);
update public.orders set status = 'preparacao' where code = 'IS-1041';
select tests.ok((select source = 'webhook' and note = 'pagamento 123' from public.order_status_history h join public.orders o on o.id = h.order_id
  where o.code = 'IS-1041' and h.to_status = 'preparacao'), 'servidor: origem e nota gravadas no histórico');

-- ── Exclusão de conta (LGPD) ─────────────────────────────────────────
delete from auth.users where id = :cliente_a;
select tests.ok((select count(*) from public.customers where id = :cliente_a) = 0, 'exclusão de conta: perfil e endereços apagados');
select tests.ok((select count(*) from public.orders where contact_email = 'a@exemplo.com' and customer_id is null) = 1, 'exclusão de conta: pedido fica, desvinculado');
rollback;

-- ── Auditoria de segurança ───────────────────────────────────────────
begin;
select tests.as_anon();
select tests.throws($$truncate public.orders$$, '42501', 'visitante: não apaga a tabela de pedidos (TRUNCATE ignora o RLS)');
select tests.throws($$delete from public.products$$, '42501', 'visitante: não apaga produtos');
select tests.throws($$select public.refresh_units_sold(array[]::uuid[])$$, '42501', 'visitante: não chama funções internas');
select tests.throws($$select nextval('public.order_number_seq')$$, '42501', 'visitante: não consome a numeração de pedidos');
rollback;

begin;
insert into auth.users (id, email, raw_user_meta_data) values
  (:cliente_a, 'a@exemplo.com', jsonb_build_object('full_name', repeat('x', 500), 'role', 'admin', 'is_admin', true)),
  (:admin,     'admin@exemplo.com', '{}');
insert into public.user_roles (user_id, role) values (:admin, 'admin');
select tests.ok(not exists (select 1 from public.user_roles where user_id = :cliente_a), 'cadastro público com "role: admin" nos dados não vira admin');
select tests.ok((select char_length(full_name) from public.customers where id = :cliente_a) = 120, 'cadastro: nome gigante é cortado em 120 caracteres');

select tests.as_user(:admin, 'aal1');
select tests.ok(not public.is_admin(), 'admin sem verificação em duas etapas não tem poder de admin');
select tests.ok((select count(*) from public.orders) = 0, 'admin sem MFA: não vê pedidos de clientes');
select tests.ok(tests.affected($$update public.products set price = 1 returning 1$$) = 0, 'admin sem MFA: não altera preços');

select tests.as_user(:cliente_a);
select tests.throws($$update public.customers set created_at = now() - interval '9 years'$$, '42501', 'cliente: não altera campos de controle do perfil');
select tests.throws($$update public.customers set full_name = repeat('x', 121)$$, '23514', 'cliente: nome limitado a 120 caracteres');
select tests.throws($$insert into public.addresses (customer_id, cep, street, number, city, uf) values (auth.uid(), '95650000', repeat('r', 201), '1', 'Igrejinha', 'RS')$$, '23514', 'cliente: endereço com tamanho limitado');
select tests.throws($$select nextval('public.order_number_seq')$$, '42501', 'cliente: não consome a numeração de pedidos');

select tests.as_superuser();
select tests.throws($$update public.settings set instagram_url = 'javascript:alert(1)'$$, '23514', 'link do Instagram só aceita https');
select tests.throws($$update public.settings set whatsapp = '<script>'$$, '23514', 'WhatsApp só aceita dígitos e sinais de telefone');
select tests.throws($$update public.product_images set storage_path = 'https://site-falso.com/x.jpg' where sort_order = 0$$, '23514', 'foto: não aceita URL externa');
select tests.throws($$update public.product_images set storage_path = 'demo/../../segredo' where sort_order = 0$$, '23514', 'foto: não aceita ".." no caminho');
select tests.throws($$update public.products set pack_style = '{"bg": "red;background:url(x)", "fg": "#ffffff", "label": "X"}' where slug = 'pocky-morango'$$, '23514', 'embalagem ilustrada: cor só em hexadecimal');
rollback;
