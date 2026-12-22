// Edge Function mp-webhook: avisos de pagamento do Mercado Pago.
//
// 1. Confere a assinatura (x-signature) com MP_WEBHOOK_SECRET. Sem assinatura válida: 401.
// 2. Não confia no conteúdo do aviso: busca o pagamento na API do Mercado Pago com o
//    Access Token (MP_ACCESS_TOKEN). Só o que a API responde vale.
// 3. Entrega o resultado a public.apply_payment(), que é idempotente: o mesmo aviso
//    repetido não muda nada.
// Resposta 2xx = recebido. Erro temporário (API fora do ar) = 5xx, e o Mercado Pago tenta de novo.
//
// Endereço para cadastrar no painel do Mercado Pago (Webhooks → evento "Pagamentos"):
//   https://<projeto>.supabase.co/functions/v1/mp-webhook
import { createClient } from '@supabase/supabase-js';
import { mp, MpError, mpToken, paymentFields, validSignature } from '../_shared/mercadopago.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' });
  const secret = Deno.env.get('MP_WEBHOOK_SECRET') ?? '';
  if (!secret || !mpToken()) {
    // Não configurado: recusa (o Mercado Pago tenta de novo mais tarde).
    console.error('mp-webhook: MP_WEBHOOK_SECRET ou MP_ACCESS_TOKEN ausente');
    return json(503, { error: 'payment_not_configured' });
  }

  const url = new URL(req.url);
  const raw = await req.text();
  if (raw.length > 8192) return json(413, { error: 'too_large' });
  let body: { type?: string; data?: { id?: string | number } } = {};
  try {
    body = raw ? JSON.parse(raw) : {};
  } catch {
    body = {};
  }
  const type = url.searchParams.get('type') ?? body.type ?? url.searchParams.get('topic');
  const dataId = url.searchParams.get('data.id') ?? (body.data?.id != null ? String(body.data.id) : null);

  if (!(await validSignature(req.headers.get('x-signature'), req.headers.get('x-request-id'), dataId, secret))) {
    console.warn('mp-webhook: assinatura inválida', { type });
    return json(401, { error: 'invalid_signature' });
  }
  if (type !== 'payment') return json(200, { ignored: type ?? 'sem tipo' });
  if (!dataId || !/^[0-9]{1,30}$/.test(dataId)) return json(200, { ignored: 'id inválido' });

  let payment: Record<string, unknown>;
  try {
    payment = await mp<Record<string, unknown>>(`/v1/payments/${dataId}`);
  } catch (e) {
    if (e instanceof MpError && e.status === 404) return json(200, { ignored: 'pagamento não encontrado' });
    console.error('mp-webhook: consulta ao Mercado Pago falhou', e instanceof MpError ? e.status : String(e));
    return json(502, { error: 'retry' });
  }

  const code = String(payment.external_reference ?? '');
  if (!/^IS-[0-9]{1,10}$/.test(code)) return json(200, { ignored: 'sem pedido da loja' });

  const { data, error } = await admin.rpc('apply_payment', { p_order_code: code, p_payment: paymentFields(payment) });
  if (error) {
    if (error.message === 'order_not_found') return json(200, { ignored: 'pedido não encontrado' });
    console.error('mp-webhook: apply_payment falhou', code, error.code, error.message);
    return json(500, { error: 'retry' });
  }
  console.log('mp-webhook', code, payment.status, data.result);
  return json(200, { ok: true });
});
