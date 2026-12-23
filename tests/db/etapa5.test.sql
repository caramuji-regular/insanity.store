-- Testes da Etapa 5: aplicar pagamentos do Mercado Pago aos pedidos.

create function pg_temp.novo_pedido(k text) returns text language sql as $$
  select public.create_order(null, jsonb_build_object(
    'idempotency_key', k,
    'customer', jsonb_build_object('name', 'Cliente Pagamento', 'email', k || '@exemplo.com', 'phone', '51999990000'),
    'shipping_option_id', 'retirada-canela', 'payment_method', 'pix',
    'items', '[{"product":"pocky-morango","quantity":2}]'::jsonb)) ->> 'code'
$$;

create function pg_temp.pg(id text, status text, amount numeric default 33.80, extra jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('id', id, 'status', status, 'status_detail', 'accredited', 'transaction_amount', amount,
    'currency_id', 'BRL', 'payment_type_id', 'credit_card', 'payment_method_id', 'visa',
    'date_approved', case when status = 'approved' then '2026-12-23T10:00:00.000-03:00' end) || extra
$$;

create function pg_temp.reason(code text, p jsonb) returns text language plpgsql as $$
begin
  perform public.apply_payment(code, p);
  return 'aplicou';
exception when sqlstate 'P0001' then
  return sqlerrm;
end $$;

-- Só o servidor aplica pagamento; ninguém de fora lê pagamentos.
begin;
select pg_temp.novo_pedido('pag-perm-01') as code \gset
select tests.as_anon();
select tests.throws($$select public.apply_payment('x', '{}')$$, '42501', 'visitante não chama apply_payment');
select tests.throws($$select count(*) from public.payments$$, '42501', 'visitante não lê pagamentos');
select tests.as_user('55555555-5555-5555-5555-555555555555');
select tests.throws($$select public.apply_payment('x', '{}')$$, '42501', 'cliente não chama apply_payment');
select tests.throws($$insert into public.payments (order_id, provider_payment_id, status, amount, currency)
  select id, '1', 'approved', 1, 'BRL' from public.orders limit 1$$, '42501', 'cliente não grava pagamento');
select tests.as_superuser();
rollback;

-- Aprovação.
begin;
select pg_temp.novo_pedido('pag-aprov-01') as code \gset
select tests.ok((public.apply_payment(:'code', pg_temp.pg('1001', 'pending', 33.80,
  '{"payment_type_id":"ticket","date_of_expiration":"2027-01-10T23:59:59.000-03:00"}')) ->> 'status') = 'aguardando',
  'pendente (boleto): pedido continua aguardando');
select tests.ok((select expires_at <= created_at + interval '7 days' and expires_at > created_at + interval '72 hours'
                 from public.orders where code = :'code'),
  'boleto pendente: reserva estendida até o vencimento, no máximo 7 dias');
select tests.ok((public.apply_payment(:'code', pg_temp.pg('1002', 'approved')) ->> 'result') = 'aprovado',
  'pagamento aprovado com o valor certo aprova o pedido');
select tests.ok((select status = 'aprovado' and paid_at is not null and expires_at is null and payment_method = 'cartao'
                 from public.orders where code = :'code'),
  'pedido aprovado: data do pagamento, sem prazo de expiração e forma real de pagamento');
select tests.ok((select source = 'webhook' and note like 'Pagamento aprovado no Mercado Pago (nº 1002)%'
                 from public.order_status_history h join public.orders o on o.id = h.order_id
                 where o.code = :'code' and h.to_status = 'aprovado'),
  'histórico registra a aprovação pelo Mercado Pago');
select tests.ok((public.apply_payment(:'code', pg_temp.pg('1002', 'approved')) ->> 'result') = 'sem_mudanca',
  'mesmo aviso repetido não muda nada (idempotente)');
select tests.ok((select count(*) from public.order_status_history h join public.orders o on o.id = h.order_id
                 where o.code = :'code' and h.to_status = 'aprovado') = 1,
  'aviso repetido não duplica o histórico');
select tests.ok((select count(*) = 2 from public.payments p join public.orders o on o.id = p.order_id where o.code = :'code'),
  'cada pagamento do Mercado Pago vira uma linha');
select tests.ok(public.expire_orders() >= 0 and (select status = 'aprovado' from public.orders where code = :'code'),
  'pedido pago não expira');

-- Segundo pagamento aprovado para o mesmo pedido.
select tests.ok((public.apply_payment(:'code', pg_temp.pg('1003', 'approved')) ->> 'result') = 'pagamento_duplicado',
  'segundo pagamento aprovado: marcado para a loja devolver');

-- Estorno antes do envio cancela e devolve o estoque.
select tests.ok((public.apply_payment(:'code', pg_temp.pg('1002', 'refunded')) ->> 'result') = 'cancelado',
  'pagamento devolvido: pedido cancelado');
select tests.ok((select stock from public.products where slug = 'pocky-morango') = 40,
  'pagamento devolvido: estoque volta');
rollback;

-- Valor diferente nunca aprova.
begin;
select pg_temp.novo_pedido('pag-valor-01') as code \gset
select tests.ok((public.apply_payment(:'code', pg_temp.pg('2001', 'approved', 0.01)) ->> 'result') = 'valor_divergente',
  'valor pago diferente do total: não aprova');
select tests.ok((select status = 'aguardando' and payment_issue = 'valor_divergente' from public.orders where code = :'code'),
  'valor divergente: pedido aguardando e marcado para a loja');
select tests.ok((public.apply_payment(:'code', pg_temp.pg('2002', 'approved', 33.80, '{"currency_id":"USD"}')) ->> 'result') = 'valor_divergente',
  'moeda diferente de real: não aprova');
rollback;

-- Recusado: o cliente pode tentar de novo.
begin;
select pg_temp.novo_pedido('pag-recusa-1') as code \gset
select tests.ok((public.apply_payment(:'code', pg_temp.pg('3001', 'rejected')) ->> 'status') = 'aguardando',
  'pagamento recusado: pedido continua aguardando');
select tests.ok((public.apply_payment(:'code', pg_temp.pg('3002', 'approved')) ->> 'status') = 'aprovado',
  'nova tentativa aprovada depois de recusa: pedido aprovado');
rollback;

-- Pago depois de expirar.
begin;
select pg_temp.novo_pedido('pag-tarde-01') as code \gset
update public.orders set expires_at = now() - interval '1 minute' where code = :'code';
select public.expire_orders();
select tests.ok((public.apply_payment(:'code', pg_temp.pg('4001', 'approved')) ->> 'result') = 'pago_apos_cancelamento',
  'pago depois de expirar: pedido não reabre e fica marcado para a loja');
select tests.ok((select status = 'cancelado' and payment_issue = 'pago_apos_cancelamento' from public.orders where code = :'code'),
  'pago depois de expirar: continua cancelado (estoque já devolvido)');
rollback;

-- Estorno depois do envio: só marca.
begin;
select pg_temp.novo_pedido('pag-envio-01') as code \gset
select public.apply_payment(:'code', pg_temp.pg('5001', 'approved'));
update public.orders set received_by = 'Cliente Pagamento', status = 'entregue' where code = :'code';
select tests.ok((public.apply_payment(:'code', pg_temp.pg('5001', 'charged_back')) ->> 'result') = 'estorno_apos_envio',
  'contestação depois da entrega: pedido marcado para a loja');
rollback;

-- Dados inválidos.
begin;
select pg_temp.novo_pedido('pag-inval-01') as code \gset
select tests.ok(pg_temp.reason('IS-0', pg_temp.pg('6001', 'approved')) = 'order_not_found', 'pedido inexistente: recusado');
select tests.ok(pg_temp.reason(:'code', pg_temp.pg('abc', 'approved')) = 'invalid_payload', 'id de pagamento inválido: recusado');
select tests.throws(format($$select public.apply_payment(%L, pg_temp.pg('6002', 'desconhecido'))$$, :'code'), '23514',
  'status desconhecido: recusado');
rollback;
