-- Etapa 5 · Pagamentos pelo Mercado Pago (Checkout Pro).
--
-- Fluxo:
--   1. Edge Function order-payment cria a "preferência" no Mercado Pago com os valores
--      DO BANCO e manda o cliente para a página de pagamento do Mercado Pago.
--      Dados de cartão nunca passam pelo nosso site nem pelo nosso servidor.
--   2. O Mercado Pago avisa a Edge Function mp-webhook (assinatura conferida). Ela NÃO
--      confia no conteúdo do aviso: consulta o pagamento na API do Mercado Pago com o
--      Access Token e entrega o resultado para public.apply_payment().
--   3. apply_payment() grava o pagamento e muda o status do pedido. Repetir o mesmo aviso
--      não muda nada (idempotente).

-- ── Pedido: dados do pagamento ───────────────────────────────────────

alter table public.orders
  add column mp_preference_id text,
  add column mp_init_point    text check (mp_init_point is null or mp_init_point ~ '^https://'),
  add column paid_at          timestamptz,
  -- Algo pede ação manual da loja (o painel mostra na Etapa 8). Ex.: pago depois de expirar.
  add column payment_issue    text check (payment_issue is null or payment_issue in (
    'valor_divergente', 'pago_apos_cancelamento', 'estorno_apos_envio', 'pagamento_duplicado'));

create index orders_payment_issue_idx on public.orders (payment_issue) where payment_issue is not null;

-- ── Pagamentos recebidos ──────────────────────────────────────────────
-- Uma linha por pagamento no Mercado Pago (um pedido pode ter um recusado e depois um aprovado).
-- Guarda só o necessário: nada de dados de cartão nem documento do pagador.

create table public.payments (
  id                   uuid primary key default gen_random_uuid(),
  order_id             uuid not null references public.orders (id) on delete cascade,
  provider             text not null default 'mercadopago' check (provider = 'mercadopago'),
  provider_payment_id  text not null check (provider_payment_id ~ '^[0-9]{1,30}$'),
  status               text not null check (status in (
    'pending', 'approved', 'authorized', 'in_process', 'in_mediation',
    'rejected', 'cancelled', 'refunded', 'charged_back')),
  status_detail        text check (char_length(status_detail) <= 100),
  payment_type         text check (char_length(payment_type) <= 40),
  payment_method_id    text check (char_length(payment_method_id) <= 40),
  amount               numeric(10, 2) not null check (amount >= 0),
  currency             text not null check (currency ~ '^[A-Z]{3}$'),
  approved_at          timestamptz,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  constraint payments_provider_id_unique unique (provider, provider_payment_id)
);

create index payments_order_idx on public.payments (order_id, created_at);

create trigger payments_updated_at
  before update on public.payments
  for each row execute function public.set_updated_at();

alter table public.payments enable row level security;
grant select on public.payments to authenticated;
-- Só a loja (admin com verificação em duas etapas) vê os pagamentos. Ninguém grava pela API.
create policy "admin lê pagamentos" on public.payments
  for select to authenticated using (public.is_admin());

-- ── Aplicar o resultado de um pagamento ───────────────────────────────

create function public.apply_payment(p_order_code text, p_payment jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order    public.orders;
  v_id       text := p_payment ->> 'id';
  v_status   text := p_payment ->> 'status';
  v_amount   numeric(10, 2);
  v_currency text := upper(coalesce(p_payment ->> 'currency_id', ''));
  v_type     text := p_payment ->> 'payment_type_id';
  v_prev     text;
  v_method   public.payment_method;
  v_hold     timestamptz;
  v_result   text := 'registrado';
begin
  begin
    v_amount := (p_payment ->> 'transaction_amount')::numeric(10, 2);
  exception when others then
    perform private.order_error('invalid_payload', '{"field":"transaction_amount"}');
  end;
  if v_id !~ '^[0-9]{1,30}$' or v_amount is null or v_status is null then
    perform private.order_error('invalid_payload');
  end if;

  -- Trava o pedido: avisos simultâneos do mesmo pedido são aplicados um de cada vez.
  select * into v_order from public.orders where code = p_order_code for update;
  if not found then
    perform private.order_error('order_not_found');
  end if;

  select status into v_prev from public.payments
  where provider = 'mercadopago' and provider_payment_id = v_id;
  if found and v_prev = v_status then
    return jsonb_build_object('order', v_order.code, 'status', v_order.status, 'result', 'sem_mudanca');
  end if;

  insert into public.payments (order_id, provider_payment_id, status, status_detail, payment_type,
                               payment_method_id, amount, currency, approved_at)
  values (v_order.id, v_id, v_status, left(p_payment ->> 'status_detail', 100), left(v_type, 40),
          left(p_payment ->> 'payment_method_id', 40), v_amount, v_currency,
          nullif(p_payment ->> 'date_approved', '')::timestamptz)
  on conflict (provider, provider_payment_id) do update
    set status = excluded.status, status_detail = excluded.status_detail,
        payment_type = excluded.payment_type, payment_method_id = excluded.payment_method_id,
        amount = excluded.amount, currency = excluded.currency, approved_at = excluded.approved_at;

  perform set_config('app.status_source', 'webhook', true);

  if v_status = 'approved' then
    if v_amount <> v_order.total or v_currency <> 'BRL' then
      -- Nunca aprova pedido com valor diferente do que o banco calculou.
      update public.orders set payment_issue = 'valor_divergente' where id = v_order.id;
      v_result := 'valor_divergente';
    elsif v_order.status = 'aguardando' then
      v_method := case v_type
        when 'bank_transfer' then 'pix' when 'ticket' then 'boleto'
        when 'credit_card' then 'cartao' when 'debit_card' then 'cartao'
        else v_order.payment_method end;
      perform set_config('app.status_note', 'Pagamento aprovado no Mercado Pago (nº ' || v_id || ')', true);
      update public.orders
      set status = 'aprovado', paid_at = coalesce(nullif(p_payment ->> 'date_approved', '')::timestamptz, now()),
          payment_method = v_method, expires_at = null
      where id = v_order.id;
      v_result := 'aprovado';
    elsif exists (select 1 from public.payments
                  where order_id = v_order.id and status = 'approved' and provider_payment_id <> v_id) then
      -- Segundo pagamento aprovado para o mesmo pedido: a loja devolve um deles.
      update public.orders set payment_issue = 'pagamento_duplicado' where id = v_order.id;
      v_result := 'pagamento_duplicado';
    elsif v_order.status = 'cancelado' then
      -- Pagou depois de o pedido expirar: o estoque já foi devolvido. A loja decide
      -- (separar de novo se houver estoque, ou devolver o dinheiro).
      update public.orders set payment_issue = 'pago_apos_cancelamento' where id = v_order.id;
      v_result := 'pago_apos_cancelamento';
    end if;

  elsif v_status in ('refunded', 'charged_back') then
    if v_order.status in ('aguardando', 'aprovado', 'preparacao') then
      perform set_config('app.status_note',
        case v_status when 'refunded' then 'Pagamento devolvido' else 'Contestação no cartão (chargeback)' end
        || ' no Mercado Pago (nº ' || v_id || ')', true);
      update public.orders set status = 'cancelado' where id = v_order.id;
      v_result := 'cancelado';
    elsif v_order.status in ('enviado', 'entregue') then
      update public.orders set payment_issue = 'estorno_apos_envio' where id = v_order.id;
      v_result := 'estorno_apos_envio';
    end if;

  elsif v_status in ('pending', 'in_process', 'authorized') and v_order.status = 'aguardando' then
    -- Boleto/Pix gerado: segura a reserva até o vencimento + compensação (no máximo 7 dias).
    v_hold := least(nullif(p_payment ->> 'date_of_expiration', '')::timestamptz + interval '1 day',
                    v_order.created_at + interval '7 days');
    if v_hold > v_order.expires_at then
      update public.orders set expires_at = v_hold where id = v_order.id;
    end if;
  end if;
  -- rejected / cancelled: o pedido continua aguardando; o cliente pode tentar de novo.

  select * into v_order from public.orders where id = v_order.id;
  return jsonb_build_object('order', v_order.code, 'status', v_order.status, 'result', v_result);
end;
$$;

revoke all on function public.apply_payment(text, jsonb) from public, anon, authenticated;
grant execute on function public.apply_payment(text, jsonb) to service_role;
