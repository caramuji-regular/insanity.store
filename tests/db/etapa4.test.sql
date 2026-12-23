-- Testes da Etapa 4: criação de pedido no servidor, reserva de estoque e expiração.

\set cli '''55555555-5555-5555-5555-555555555555'''
\set outro '''66666666-6666-6666-6666-666666666666'''

create temp table _p (payload jsonb);
-- Pedido base: 2 Pocky (16,90) + 1 Kit Kat Matcha (promo 31,90), entrega padrão (24,90).
-- O "price" enviado pelo navegador é ignorado.
insert into _p values ('{
  "idempotency_key": "teste-chave-0001",
  "customer": {"name": "Cliente Pedido", "email": "Pedido@Exemplo.com", "phone": "(51) 99999-0000"},
  "shipping_option_id": "padrao",
  "address": {"cep": "95680-000", "street": "Rua A", "number": "10", "city": "Canela", "uf": "RS"},
  "payment_method": "pix",
  "items": [{"product": "pocky-morango", "quantity": 1, "price": 0.01},
            {"product": "kitkat-matcha", "quantity": 1},
            {"product": "pocky-morango", "quantity": 1}]
}');
grant select on _p to anon, authenticated;

create function pg_temp.pay(k text, changes jsonb default '{}') returns jsonb language sql as
$$ select (select payload from _p) || jsonb_build_object('idempotency_key', k) || changes $$;

-- Só o servidor cria pedido.
begin;
select tests.as_anon();
select tests.throws($$select public.create_order(null, (select payload from _p))$$, '42501', 'visitante não chama create_order direto');
select tests.as_user(:cli);
select tests.throws($$select public.create_order(auth.uid(), (select payload from _p))$$, '42501', 'cliente não chama create_order direto');
select tests.as_superuser();
rollback;

begin;
insert into auth.users (id, email) values (:cli, 'c@exemplo.com'), (:outro, 'o@exemplo.com');
create temp table _r as select public.create_order(:cli, (select payload from _p)) as r;

select tests.ok((select (r ->> 'total')::numeric = 16.90 * 2 + 31.90 + 24.90 and not (r ->> 'repeated')::boolean from _r),
  'total recalculado no banco (preços e frete do banco; preço do navegador ignorado)');
select tests.ok((select status = 'aguardando' and customer_id = :cli and contact_email = 'pedido@exemplo.com'
                        and contact_phone = '51999990000' and expires_at > now() + interval '71 hours'
                 from public.orders where code = (select r ->> 'code' from _r)),
  'pedido aguardando, do cliente, com prazo de 72 h para pagar');
select tests.ok((select count(*) = 2 and sum(quantity) = 3 from public.order_items i join public.orders o on o.id = i.order_id
                 where o.code = (select r ->> 'code' from _r)),
  'itens repetidos somados em uma linha');
select tests.ok((select stock from public.products where slug = 'pocky-morango') = 38
            and (select stock from public.products where slug = 'kitkat-matcha') = 15,
  'estoque reservado (descontado)');
select tests.ok((select source = 'cliente' and note = 'Pedido criado no site' from public.order_status_history h
                 join public.orders o on o.id = h.order_id where o.code = (select r ->> 'code' from _r)),
  'histórico registra a criação pelo cliente');

-- Mesmo envio de novo: mesmo pedido, estoque não sai duas vezes.
select tests.ok((select (public.create_order(:cli, (select payload from _p)) ->> 'repeated')::boolean),
  'mesma chave: devolve o mesmo pedido');
select tests.ok((select stock from public.products where slug = 'pocky-morango') = 38,
  'mesma chave: estoque não é descontado de novo');
select tests.throws($$select public.create_order('66666666-6666-6666-6666-666666666666', (select payload from _p))$$, 'P0001',
  'chave de outro cliente é recusada');

-- Cancelar devolve o estoque e não pode reabrir.
update public.orders set status = 'cancelado' where code = (select r ->> 'code' from _r);
select tests.ok((select stock from public.products where slug = 'pocky-morango') = 40,
  'cancelar devolve o estoque');
select tests.throws($$update public.orders set status = 'aprovado' where code = (select r ->> 'code' from _r)$$, '22023',
  'pedido cancelado não pode ser reaberto');
rollback;

-- Erros com motivo claro.
create function pg_temp.reason(p jsonb) returns text language plpgsql as $$
begin
  perform public.create_order(null, p);
  return 'criou';
exception when sqlstate 'P0001' then
  return sqlerrm;
end $$;

begin;
select tests.ok(pg_temp.reason(pg_temp.pay('k-estoque-01', '{"items":[{"product":"pocky-morango","quantity":41}]}')) = 'out_of_stock',
  'mais que o estoque: out_of_stock');
select tests.ok(pg_temp.reason(pg_temp.pay('k-esgotado-1', '{"items":[{"product":"honey-butter-chip","quantity":1}]}')) = 'out_of_stock',
  'produto esgotado: out_of_stock');
select tests.ok(pg_temp.reason(pg_temp.pay('k-alcool-01', '{"items":[{"product":"amarula-cream","quantity":1}]}')) = 'product_unavailable',
  '+18 com venda de álcool desligada: indisponível');
select tests.ok(pg_temp.reason(pg_temp.pay('k-nada-0001', '{"items":[{"product":"nao-existe","quantity":1}]}')) = 'product_unavailable',
  'produto inexistente: indisponível');
select tests.ok(pg_temp.reason(pg_temp.pay('k-qtd-00001', '{"items":[{"product":"pocky-morango","quantity":0}]}')) = 'invalid_payload',
  'quantidade zero recusada');
select tests.ok(pg_temp.reason(pg_temp.pay('k-email-001', '{"customer":{"name":"Fulano","email":"sem-arroba","phone":"51999990000"}}')) = 'invalid_payload',
  'e-mail inválido recusado');
select tests.ok(pg_temp.reason(pg_temp.pay('k-endereco1', '{"address":{}}')) = 'invalid_payload',
  'entrega sem endereço recusada');
select tests.ok(pg_temp.reason(pg_temp.pay('k-retira-01', '{"address":{}, "shipping_option_id":"retirada-canela"}')) = 'criou',
  'retirada na loja não exige endereço');
select tests.ok(pg_temp.reason(pg_temp.pay('k-frete-001', '{"shipping_option_id":"nao-existe"}')) = 'shipping_unavailable',
  'opção de entrega inexistente recusada');
select tests.ok(pg_temp.reason(pg_temp.pay('curta')) = 'invalid_payload', 'chave de idempotência curta recusada');
update public.products set active = false where slug = 'kitkat-matcha';
select tests.ok(pg_temp.reason(pg_temp.pay('k-inativo-1')) = 'product_unavailable', 'produto inativo: indisponível');
rollback;

begin;
update public.settings set sells_alcohol = true;
select tests.ok(pg_temp.reason(pg_temp.pay('k-idade-001', '{"items":[{"product":"amarula-cream","quantity":1}]}')) = 'age_required',
  '+18 sem data de nascimento: recusado');
select tests.ok(pg_temp.reason(pg_temp.pay('k-idade-002', jsonb_build_object('items', '[{"product":"amarula-cream","quantity":1}]'::jsonb,
  'customer', jsonb_build_object('name', 'Menor', 'email', 'm@exemplo.com', 'phone', '51999990000',
                                 'birth_date', (current_date - interval '17 years')::date)))) = 'age_required',
  '+18 para menor de idade: recusado');
select tests.ok(pg_temp.reason(pg_temp.pay('k-idade-003', jsonb_build_object('items', '[{"product":"amarula-cream","quantity":1}]'::jsonb,
  'customer', jsonb_build_object('name', 'Adulto', 'email', 'a@exemplo.com', 'phone', '51999990000', 'birth_date', '1990-01-01')))) = 'criou',
  '+18 para adulto: aceito, com data da confirmação de idade');
select tests.ok((select age_confirmed_at is not null and birth_date = '1990-01-01' from public.orders where idempotency_key = 'k-idade-003'),
  '+18: pedido guarda nascimento e hora da confirmação');
rollback;

-- Limite de pedidos em aberto por e-mail.
begin;
select pg_temp.reason(pg_temp.pay('k-limite-0' || n, '{"items":[{"product":"pocky-morango","quantity":1}]}')) from generate_series(1, 5) n;
select tests.ok(pg_temp.reason(pg_temp.pay('k-limite-06', '{"items":[{"product":"pocky-morango","quantity":1}]}')) = 'too_many_open_orders',
  'sexto pedido em aberto do mesmo e-mail em 24 h: recusado');
rollback;

-- Expiração.
begin;
select public.create_order(null, pg_temp.pay('k-expira-01'));
select public.create_order(null, pg_temp.pay('k-expira-02', '{"customer":{"name":"Outra","email":"outra@exemplo.com","phone":"51999990001"}}'));
update public.orders set expires_at = now() - interval '1 minute' where idempotency_key = 'k-expira-01';
select tests.ok(public.expire_orders() = 1, 'expira só o pedido vencido');
select tests.ok((select status = 'cancelado' from public.orders where idempotency_key = 'k-expira-01')
            and (select status = 'aguardando' from public.orders where idempotency_key = 'k-expira-02'),
  'pedido vencido cancelado; o outro continua aguardando');
select tests.ok((select stock from public.products where slug = 'pocky-morango') = 38,
  'expirar devolve o estoque do pedido vencido');
select tests.ok((select source = 'sistema' and note = 'Pedido expirou sem pagamento' from public.order_status_history h
                 join public.orders o on o.id = h.order_id where o.idempotency_key = 'k-expira-01' and h.to_status = 'cancelado'),
  'histórico registra a expiração pelo sistema');
select tests.throws($$set local role anon; select public.expire_orders()$$, '42501', 'visitante não dispara a expiração');
rollback;

-- Mercadoria já enviada: cancelar não devolve estoque sozinho.
begin;
select public.create_order(null, pg_temp.pay('k-enviado-1'));
update public.orders set status = 'aprovado' where idempotency_key = 'k-enviado-1';
update public.orders set tracking_code = 'BR123456789', status = 'enviado' where idempotency_key = 'k-enviado-1';
update public.orders set status = 'cancelado' where idempotency_key = 'k-enviado-1';
select tests.ok((select stock from public.products where slug = 'pocky-morango') = 38,
  'cancelar pedido já enviado não devolve estoque automaticamente');
rollback;
