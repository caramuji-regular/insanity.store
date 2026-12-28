// Edge Function me-webhook: avisos de status das etiquetas do Melhor Envio.
// Endereço a cadastrar no aplicativo (Área Dev → Novo Webhook):
//   https://<projeto>.supabase.co/functions/v1/me-webhook
//
// Confere a assinatura X-ME-Signature (HMAC-SHA256 do corpo com o secret do aplicativo,
// ME_CLIENT_SECRET). Aviso sem assinatura válida: 401, nada muda. Etiqueta que não é da loja:
// ignorada. O mesmo aviso repetido não muda nada (o banco guarda os avisos já recebidos).
import { createClient } from '@supabase/supabase-js';
import { validMeSignature } from '../_shared/melhorenvio.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' });
  const raw = await req.text();
  if (raw.length > 32 * 1024) return json(413, { error: 'too_large' });

  const secret = Deno.env.get('ME_CLIENT_SECRET') ?? '';
  if (!(await validMeSignature(raw, req.headers.get('x-me-signature'), secret))) {
    console.warn('me-webhook: assinatura inválida');
    return json(401, { error: 'invalid_signature' });
  }

  let body: { event?: string; data?: Record<string, unknown> };
  try {
    body = JSON.parse(raw);
  } catch {
    return json(400, { error: 'invalid_payload' });
  }
  const event = String(body?.event ?? '');
  const id = String(body?.data?.id ?? '');
  if (!/^order\.[a-z_]{3,30}$/.test(event) || !/^[0-9a-f-]{36}$/.test(id)) return json(200, { result: 'ignorado' });

  const { data, error } = await admin.rpc('shipment_apply_status', {
    p_me_order_id: id, p_data: body.data, p_event: event, p_source: 'webhook',
  });
  if (error) {
    // 500: o Melhor Envio tenta de novo (5 vezes, a cada 15 minutos).
    console.error('me-webhook: aplicar status falhou', event, error.code);
    return json(500, { error: 'internal' });
  }
  console.info('me-webhook', event, data?.result);
  return json(200, { result: data?.result ?? 'ok' });
});
