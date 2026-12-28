// Edge Function me-oauth: o dono pede para conectar a conta do Melhor Envio.
// Devolve o endereço de autorização do Melhor Envio com um "state" de uso único (10 min),
// gerado no banco e preso ao usuário. O retorno chega em me-oauth-callback.
import { cors, reply } from '../_shared/http.ts';
import { meApp, meBase, meConfigured, meEnv, ME_SCOPES } from '../_shared/melhorenvio.ts';
import { asCaller } from '../_shared/owner.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(req) });
  if (req.method !== 'POST') return reply(req, 405, { error: 'method_not_allowed' });
  if (!meConfigured()) return reply(req, 503, { error: 'melhor_envio_not_configured' });

  const caller = asCaller(req);
  if (!caller) return reply(req, 401, { error: 'unauthorized' });
  // me_oauth_state_create só funciona para o dono com verificação em duas etapas.
  const { data: state, error } = await caller.rpc('me_oauth_state_create');
  if (error) {
    if (error.code === '42501') return reply(req, 403, { error: 'forbidden' });
    console.error('me-oauth: state', error.code);
    return reply(req, 500, { error: 'internal' });
  }
  const app = meApp();
  const url = new URL(`${meBase()}/oauth/authorize`);
  url.searchParams.set('client_id', app.clientId);
  url.searchParams.set('redirect_uri', app.redirectUri);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('state', String(state));
  url.searchParams.set('scope', ME_SCOPES.join(' '));
  return reply(req, 200, { url: url.toString(), env: meEnv() });
});
