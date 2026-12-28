// Edge Function me-oauth-callback: retorno da autorização do Melhor Envio.
// Confere e consome o "state" (uso único, 10 min, preso ao dono), confere de novo que quem
// pediu ainda é dono, troca o código pelos tokens e grava no banco. Volta para o painel.
// Endereço a cadastrar no aplicativo do Melhor Envio (callback):
//   https://<projeto>.supabase.co/functions/v1/me-oauth-callback
import { createClient } from '@supabase/supabase-js';
import { exchangeCode, MeError, meConfigured } from '../_shared/melhorenvio.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

function back(result: 'ok' | 'erro', reason?: string): Response {
  const site = (Deno.env.get('SITE_URL') ?? '').replace(/\/+$/, '');
  const q = `melhorenvio=${result}${reason ? `&motivo=${encodeURIComponent(reason)}` : ''}`;
  if (/^https?:\/\//.test(site)) {
    return new Response(null, { status: 303, headers: { Location: `${site}/admin/configuracoes?${q}`, 'Cache-Control': 'no-store' } });
  }
  const text = result === 'ok'
    ? 'Melhor Envio conectado. Pode fechar esta aba e voltar ao painel.'
    : `Não foi possível conectar o Melhor Envio (${reason ?? 'erro'}). Volte ao painel e tente de novo.`;
  return new Response(`<!doctype html><meta charset="utf-8"><title>Melhor Envio</title><p>${text}</p>`, {
    status: result === 'ok' ? 200 : 400,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

Deno.serve(async (req) => {
  if (req.method !== 'GET') return new Response('method not allowed', { status: 405 });
  if (!meConfigured()) return back('erro', 'nao_configurado');
  const url = new URL(req.url);
  const code = url.searchParams.get('code') ?? '';
  const state = url.searchParams.get('state') ?? '';
  if (url.searchParams.get('error')) return back('erro', 'autorizacao_negada');
  if (!/^[0-9a-f]{64}$/.test(state) || !code || code.length > 4096) return back('erro', 'pedido_invalido');

  const { data: userId, error } = await admin.rpc('me_oauth_state_consume', { p_state: state });
  if (error) {
    console.error('me-oauth-callback: state', error.code);
    return back('erro', 'interno');
  }
  if (!userId) return back('erro', 'link_vencido');
  const { data: role } = await admin.from('user_roles').select('role').eq('user_id', userId).eq('role', 'admin').maybeSingle();
  if (!role) return back('erro', 'sem_permissao');

  try {
    await exchangeCode(admin, code, userId);
  } catch (e) {
    console.error('me-oauth-callback: troca do código falhou', e instanceof MeError ? `${e.status} ${e.body}` : 'erro');
    return back('erro', 'troca_do_codigo');
  }
  console.info('melhor envio conectado');
  return back('ok');
});
