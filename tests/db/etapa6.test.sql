-- Testes da Etapa 6: frete pelo Melhor Envio (cotação salva, pedido, etiqueta e rastreio).

\set dono '''d6d6d6d6-0000-4000-8000-0000000000d6'''
\set cli  '''c6c6c6c6-0000-4000-8000-0000000000c6'''

begin;
insert into auth.users (id, email) values (:dono, 'dono6@exemplo.com'), (:cli, 'cliente6@exemplo.com');
insert into public.user_roles (user_id, role) values (:dono, 'admin');
update public.products set weight_grams = 50, length_cm = 15, width_cm = 8, height_cm = 3.2 where slug = 'pocky-morango';

-- ── Quem enxerga o quê ────────────────────────────────────────────────
select tests.as_anon();
select tests.throws($$select count(*) from public.shipping_quotes$$, '42501', 'visitante não lê cotações salvas');
select tests.throws($$select count(*) from public.shipping_config$$, '42501', 'visitante não lê a configuração de envio');
select tests.throws($$select public.save_shipping_quote('95680000', '01001000', '[]', '[]')$$, '42501', 'visitante não grava cotação');
select tests.throws($$select public.shipping_quote_items('[]')$$, '42501', 'visitante não chama shipping_quote_items');
select tests.throws($$select public.me_auth_get()$$, '42501', 'visitante não lê tokens do Melhor Envio');
select tests.throws($$select public.label_begin(gen_random_uuid())$$, '42501', 'visitante não compra etiqueta');
select tests.throws($$select public.me_oauth_state_create()$$, '42501', 'visitante não inicia a conexão');

select tests.as_user(:cli, 'aal2');
select tests.ok((select count(*) from public.shipping_config) = 0, 'cliente logado: não vê a configuração de envio (remetente)');
select tests.ok((select count(*) from public.shipments) = 0, 'cliente logado: não vê etiquetas');
select tests.throws($$select public.me_auth_get()$$, '42501', 'cliente não lê tokens');
select tests.throws($$select public.me_oauth_state_create()$$, '42501', 'cliente não inicia a conexão');
select tests.throws($$select public.me_connection_status()$$, '42501', 'cliente não vê a situação da conexão');
select tests.throws($$select public.shipment_apply_status('x', '{}', 'order.posted', 'webhook')$$, '42501', 'cliente não aplica status de envio');

select tests.as_user(:dono, 'aal1');
select tests.throws($$select public.me_oauth_state_create()$$, '42501', 'dono só com senha: não conecta o Melhor Envio');

select tests.as_user(:dono, 'aal2');
select tests.ok((select count(*) from public.shipping_config) = 1, 'dono vê a configuração de envio');
select tests.ok(tests.affected($$update public.shipping_config set origin_cep = '95680000' where id returning 1$$) = 1,
  'dono altera o CEP de origem');
select tests.throws($$update public.shipping_config set origin_cep = '123' where id$$, '23514', 'CEP de origem inválido é recusado');
select tests.ok((public.me_connection_status() ->> 'connected') = 'false', 'sem conexão: painel mostra "não conectado"');
select public.me_oauth_state_create() as state \gset
select tests.ok(length(:'state') = 64, 'dono gera o state da conexão (64 caracteres)');
select tests.as_superuser();
select tests.ok((select count(*) from private.me_oauth_states where state_hash = :'state') = 0, 'state guardado só como hash');
select tests.ok(public.me_oauth_state_consume(:'state') = :dono::uuid, 'retorno com o state certo identifica o dono');
select tests.ok(public.me_oauth_state_consume(:'state') is null, 'state não serve duas vezes');
select tests.ok(public.me_oauth_state_consume('qualquer') is null, 'state inventado é recusado');

-- Tokens: renovação não atropela outra renovação.
select tests.ok(public.me_auth_save('sandbox', 'acc-1', 'ref-1', 2592000, 'shipping-calculate', :dono), 'grava a conexão');
select tests.ok(public.me_auth_save('sandbox', 'acc-2', 'ref-2', 2592000, '', null, 'ref-1'), 'renovação com o refresh atual grava');
select tests.ok(not public.me_auth_save('sandbox', 'acc-3', 'ref-3', 2592000, '', null, 'ref-1'),
  'renovação com refresh antigo não grava (outra renovação já aconteceu)');
select tests.ok((public.me_auth_get() ->> 'access_token') = 'acc-2' and (public.me_auth_get() ->> 'scope') = 'shipping-calculate',
  'fica o token da renovação válida, com o escopo mantido');
select tests.as_user(:dono, 'aal2');
select tests.ok((public.me_connection_status() ->> 'connected') = 'true' and not (public.me_connection_status() ? 'access_token'),
  'painel vê "conectado" sem receber o token');
select tests.as_superuser();
select tests.ok(public.me_job_due('teste', interval '1 hour') and not public.me_job_due('teste', interval '1 hour'),
  'tarefa periódica roda no máximo 1 vez por intervalo');
rollback;

-- ── Itens da cotação ──────────────────────────────────────────────────
begin;
update public.shipping_config set origin_cep = '95680000' where id;
update public.products set weight_grams = 50, length_cm = 15, width_cm = 8, height_cm = 3.2 where slug = 'pocky-morango';
select public.shipping_quote_items('[{"product":"pocky-morango","quantity":1},{"product":"pocky-morango","quantity":2},{"product":"nao-existe","quantity":1}]') as q \gset
select tests.ok((:'q'::jsonb -> 'items') = '[{"qty":3,"slug":"nao-existe"},{"qty":3,"slug":"pocky-morango"}]'::jsonb
  or (:'q'::jsonb -> 'items') = '[{"qty":1,"slug":"nao-existe"},{"qty":3,"slug":"pocky-morango"}]'::jsonb,
  'itens repetidos somados e ordenados');
select tests.ok((:'q'::jsonb -> 'unavailable') = '["nao-existe"]'::jsonb, 'produto inexistente aparece como indisponível');
select tests.ok((:'q'::jsonb ->> 'cep_from') = '95680000', 'cotação usa o CEP de origem configurado');
select tests.ok((:'q'::jsonb -> 'products' -> 0 ->> 'unit_price')::numeric = 16.90
  and (:'q'::jsonb -> 'products' -> 0 ->> 'weight_grams')::int = 50, 'preço e peso vêm do banco');
update public.products set weight_grams = null where slug = 'coca-vanilla';
select tests.ok((public.shipping_quote_items('[{"product":"coca-vanilla","quantity":1}]') -> 'missing_dimensions') ? 'coca-vanilla'
  or (public.shipping_quote_items('[{"product":"coca-vanilla","quantity":1}]') -> 'unavailable') ? 'coca-vanilla',
  'produto sem peso/medidas é apontado (não cota com dado inventado)');
select tests.throws($$select public.shipping_quote_items('[{"product":"pocky-morango","quantity":0}]')$$, 'P0001', 'quantidade 0 é recusada');
rollback;

-- ── Pedido com cotação ────────────────────────────────────────────────
create function pg_temp.cotacao(cep text default '01001000', minutos int default 30) returns uuid language sql as $$
  select public.save_shipping_quote('95680000', cep, '[{"qty":2,"slug":"pocky-morango"}]'::jsonb,
    '[{"service_id":1,"name":"PAC","company":"Correios","price":"23.45","delivery_min":5,"delivery_max":7,"packages":[{"weight":"0.10","dimensions":{"height":7,"width":8,"length":15}}]},
      {"service_id":2,"name":"SEDEX","company":"Correios","price":"41.10","delivery_min":2,"delivery_max":3,"packages":[]}]'::jsonb)
$$;
create function pg_temp.pedido(k text, quote uuid, service int, cep text default '01001000', qty int default 2, doc text default '123.456.789-09') returns jsonb language sql as $$
  select public.create_order(null, jsonb_build_object(
    'idempotency_key', k,
    'customer', jsonb_build_object('name', 'Cliente Frete', 'email', k || '@exemplo.com', 'phone', '51999990000'),
    'shipping_quote_id', quote, 'shipping_service_id', service, 'payment_method', 'cartao',
    'address', jsonb_build_object('cep', cep, 'street', 'Praça da Sé', 'number', '1', 'district', 'Sé', 'city', 'São Paulo', 'uf', 'SP',
      'document', doc),
    'items', jsonb_build_array(jsonb_build_object('product', 'pocky-morango', 'quantity', qty))))
$$;
create function pg_temp.reason(cmd text) returns text language plpgsql as $$
begin
  execute cmd;
  return 'ok';
exception when sqlstate 'P0001' then
  return sqlerrm;
end $$;

begin;
select pg_temp.cotacao() as q \gset
select pg_temp.pedido('frete-ok-01', :'q', 2) as r \gset
select tests.ok((:'r'::jsonb ->> 'total')::numeric = 16.90 * 2 + 41.10, 'pedido com SEDEX: total = produtos + frete da cotação salva');
select tests.ok((select shipping_price = 41.10 and shipping_name = 'Correios SEDEX' and shipping_service_id = 2
                   and shipping_company = 'Correios' and shipping_delivery_max = 3 and not is_pickup
                   and shipping_option_id = 'melhor-envio' and shipping_quote ->> 'quote_id' = :'q'
                 from public.orders where code = :'r'::jsonb ->> 'code'),
  'pedido guarda a cotação escolhida (serviço, transportadora, preço, prazo)');
select tests.ok((select ship_document = '12345678909' from public.orders where code = :'r'::jsonb ->> 'code'),
  'CPF de quem recebe guardado só com números (para a etiqueta)');
select tests.ok(pg_temp.reason(format($$select pg_temp.pedido('frete-cpf-01', %L, 1, '01001000', 2, '111.111.111-11')$$, :'q')) = 'invalid_payload',
  'CPF inválido é recusado');
select tests.ok(pg_temp.reason(format($$select pg_temp.pedido('frete-cpf-02', %L, 1, '01001000', 2, '')$$, :'q')) = 'invalid_payload',
  'entrega pelo Melhor Envio sem CPF é recusada');
select tests.ok(pg_temp.reason(format($$select pg_temp.pedido('frete-cep-01', %L, 1, '20040002')$$, :'q')) = 'shipping_quote_mismatch',
  'cotação de outro CEP é recusada');
select tests.ok(pg_temp.reason(format($$select pg_temp.pedido('frete-itens-01', %L, 1, '01001000', 3)$$, :'q')) = 'shipping_quote_mismatch',
  'carrinho diferente do cotado é recusado');
select tests.ok(pg_temp.reason(format($$select pg_temp.pedido('frete-serv-01', %L, 99)$$, :'q')) = 'shipping_unavailable',
  'serviço que não estava na cotação é recusado');
select tests.ok(pg_temp.reason($$select pg_temp.pedido('frete-inexiste-01', gen_random_uuid(), 1)$$) = 'shipping_quote_expired',
  'cotação inexistente é recusada');
update public.shipping_quotes set expires_at = now() - interval '1 minute' where id = :'q';
select tests.ok(pg_temp.reason(format($$select pg_temp.pedido('frete-venc-01', %L, 1)$$, :'q')) = 'shipping_quote_expired',
  'cotação vencida (30 min) é recusada');
select tests.ok(pg_temp.reason($$select public.create_order(null, jsonb_build_object(
    'idempotency_key', 'frete-sem-cotacao', 'customer', jsonb_build_object('name', 'Cliente Frete', 'email', 'sc@exemplo.com', 'phone', '51999990000'),
    'shipping_option_id', 'melhor-envio', 'payment_method', 'pix',
    'address', jsonb_build_object('cep', '01001000', 'street', 'Rua', 'number', '1', 'city', 'São Paulo', 'uf', 'SP'),
    'items', '[{"product":"pocky-morango","quantity":1}]'::jsonb))$$) = 'shipping_unavailable',
  'entrega do Melhor Envio sem cotação é recusada (preço nunca vem do navegador)');
select tests.ok(pg_temp.reason($$select public.create_order(null, jsonb_build_object(
    'idempotency_key', 'frete-retirada-01', 'customer', jsonb_build_object('name', 'Cliente Frete', 'email', 'ret@exemplo.com', 'phone', '51999990000'),
    'shipping_option_id', 'retirada-canela', 'payment_method', 'pix',
    'items', '[{"product":"pocky-morango","quantity":1}]'::jsonb))$$) = 'ok',
  'retirada na loja continua funcionando');
rollback;

-- ── Etiqueta: só depois do pagamento confirmado ───────────────────────
begin;
select pg_temp.cotacao() as q \gset
select pg_temp.pedido('frete-label-01', :'q', 1) ->> 'code' as code \gset
select id as oid, total from public.orders where code = :'code' \gset
select tests.ok(pg_temp.reason(format('select public.label_begin(%L)', :'oid')) = 'payment_not_confirmed',
  'pedido não pago: etiqueta bloqueada');
select public.apply_payment(:'code', jsonb_build_object('id', '6001', 'status', 'approved', 'transaction_amount', :'total',
  'currency_id', 'BRL', 'payment_type_id', 'credit_card', 'payment_method_id', 'visa', 'date_approved', now()::text));
select tests.ok((select status = 'aprovado' from public.orders where id = :'oid'), 'pagamento aprovado');
select tests.ok(pg_temp.reason(format('select public.label_begin(%L)', :'oid')) = 'sender_incomplete',
  'remetente incompleto: etiqueta bloqueada com aviso');
update public.shipping_config set origin_cep = '95680000', sender_name = 'Loja Teste', sender_phone = '51999990000',
  sender_company_document = '11222333000181', sender_street = 'Rua Teste', sender_number = '10', sender_district = 'Centro',
  sender_city = 'Canela', sender_uf = 'RS' where id;
select tests.ok(pg_temp.reason(format('select public.label_begin(%L)', :'oid')) = 'invoice_required',
  'sem chave da NF-e e sem declaração de conteúdo: etiqueta bloqueada');
update public.orders set invoice_key = repeat('1', 44) where id = :'oid';
select public.label_begin(:'oid') as b \gset
select tests.ok((:'b'::jsonb -> 'shipment' ->> 'step') = 'novo' and (:'b'::jsonb -> 'order' -> 'quote' ->> 'service_id') = '1',
  'pago + remetente + NF-e: compra liberada com a cotação salva');
select tests.ok(pg_temp.reason(format('select public.label_begin(%L)', :'oid')) = 'label_in_progress',
  'clique duplo: segunda compra ao mesmo tempo é bloqueada');
select public.label_update(:'oid', '{"me_order_id":"aaaaaaaa-0000-4000-8000-000000000001","step":"carrinho","protocol":"ORD-1"}');
select tests.ok(pg_temp.reason(format($$select public.label_update(%L, '{"me_order_id":"bbbbbbbb-0000-4000-8000-000000000002"}')$$, :'oid')) = 'label_conflict',
  'etiqueta já criada no Melhor Envio não é trocada por outra');
select public.label_update(:'oid', '{"step":"pago","paid_at":"2026-12-27T12:00:00Z"}');
select public.label_update(:'oid', '{"step":"carrinho"}', true);
select tests.ok((select step = 'pago' and locked_until is null from public.shipments where order_id = :'oid'),
  'etapa da compra só anda para frente; trava liberada no fim');
select tests.ok((public.label_begin(:'oid') -> 'shipment' ->> 'me_order_id') = 'aaaaaaaa-0000-4000-8000-000000000001',
  'repetir a compra continua a mesma etiqueta (não compra outra)');
select public.label_update(:'oid', '{"step":"gerado"}', true);

-- Rastreio.
select tests.ok((public.shipment_apply_status('aaaaaaaa-0000-4000-8000-000000000001',
  '{"status":"posted","tracking":null}', 'order.posted', 'webhook') ->> 'result') = 'registrado',
  'postado ainda sem código de rastreio: só registra (pedido não vira enviado sem rastreio)');
select tests.ok((public.shipment_apply_status('aaaaaaaa-0000-4000-8000-000000000001',
  '{"status":"posted","tracking":"ME2300ABCDBR","tracking_url":"https://www.melhorrastreio.com.br/rastreio/ME2300ABCDBR","posted_at":"2026-12-27T13:00:00Z"}',
  'order.tracking', 'consulta') ->> 'result') = 'enviado', 'postado com rastreio: pedido vira "Enviado"');
select tests.ok((select status = 'enviado' and tracking_code = 'ME2300ABCDBR' and carrier = 'Correios' and shipped_at is not null
                 from public.orders where id = :'oid'), 'pedido guarda o código de rastreio e a transportadora');
select tests.ok((select note = 'Postado na transportadora (Melhor Envio)' and source = 'sistema'
                 from public.order_status_history where order_id = :'oid' and to_status = 'enviado'),
  'histórico registra a postagem');
select public.shipment_apply_status('aaaaaaaa-0000-4000-8000-000000000001', '{"status":"posted"}', 'order.posted', 'webhook');
select tests.ok((select count(*) from public.shipment_events where me_order_id = 'aaaaaaaa-0000-4000-8000-000000000001'
                 and event = 'order.posted') = 1, 'aviso repetido não duplica');
select tests.ok((public.shipment_apply_status('aaaaaaaa-0000-4000-8000-000000000001',
  '{"status":"delivered","delivered_at":"2026-12-29T10:00:00Z"}', 'order.delivered', 'webhook') ->> 'result') = 'entregue',
  'entregue: pedido vira "Entregue"');
select tests.ok((select status = 'entregue' and delivered_at is not null from public.orders where id = :'oid'),
  'data de entrega registrada (prova contra "não recebi")');
select tests.ok((public.shipment_apply_status('cccccccc-0000-4000-8000-000000000003', '{"status":"posted"}', 'order.posted', 'webhook') ->> 'result') = 'desconhecido',
  'aviso de etiqueta que não é da loja é ignorado');
select tests.ok((public.get_order_by_token(:'code', (select access_token from public.orders where code = :'code')) ->> 'tracking_url')
  like 'https://www.melhorrastreio.com.br/%', 'acompanhar pedido mostra rastreio e link');
rollback;

-- Declaração de conteúdo ligada: dispensa a NF-e.
begin;
select pg_temp.cotacao() as q \gset
select pg_temp.pedido('frete-dce-01', :'q', 1) ->> 'code' as code \gset
select id as oid, total from public.orders where code = :'code' \gset
select public.apply_payment(:'code', jsonb_build_object('id', '6002', 'status', 'approved', 'transaction_amount', :'total',
  'currency_id', 'BRL', 'payment_type_id', 'credit_card', 'payment_method_id', 'visa', 'date_approved', now()::text));
update public.shipping_config set origin_cep = '95680000', sender_name = 'Loja Teste', sender_phone = '51999990000',
  sender_document = '12345678909', sender_street = 'Rua Teste', sender_number = '10', sender_city = 'Canela', sender_uf = 'RS',
  non_commercial = true where id;
select tests.ok(pg_temp.reason(format('select public.label_begin(%L)', :'oid')) = 'ok',
  'declaração de conteúdo ligada pelo dono: etiqueta liberada sem NF-e');
-- Pagamento com valor divergente não libera etiqueta.
update public.orders set payment_issue = 'valor_divergente' where id = :'oid';
update public.shipments set locked_until = null where order_id = :'oid';
select tests.ok(pg_temp.reason(format('select public.label_begin(%L)', :'oid')) = 'payment_not_confirmed',
  'pedido com pendência de pagamento: etiqueta bloqueada');
rollback;
