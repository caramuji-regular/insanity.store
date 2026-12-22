// Testes da conferência de assinatura dos avisos do Mercado Pago.
// Rodar: deno test supabase/functions/_shared/
import { validSignature } from './mercadopago.ts';

const secret = 'segredo-de-teste';
// Assinatura calculada à parte (HMAC-SHA256 de "id:123456;request-id:req-1;ts:1700000000;").
async function sign(manifest: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(manifest)))]
    .map((b) => b.toString(16).padStart(2, '0')).join('');
}
const assert = (c: boolean, m: string) => { if (!c) throw new Error(m); };

Deno.test('assinatura correta é aceita', async () => {
  const v1 = await sign('id:123456;request-id:req-1;ts:1700000000;');
  assert(await validSignature(`ts=1700000000,v1=${v1}`, 'req-1', '123456', secret), 'deveria aceitar');
});

Deno.test('assinatura de outro pagamento é recusada', async () => {
  const v1 = await sign('id:123456;request-id:req-1;ts:1700000000;');
  assert(!(await validSignature(`ts=1700000000,v1=${v1}`, 'req-1', '999999', secret)), 'trocar o id deveria falhar');
});

Deno.test('assinatura com outro segredo, sem cabeçalho ou malformada é recusada', async () => {
  const v1 = await sign('id:123456;request-id:req-1;ts:1700000000;');
  assert(!(await validSignature(`ts=1700000000,v1=${v1}`, 'req-1', '123456', 'outro')), 'outro segredo');
  assert(!(await validSignature(null, 'req-1', '123456', secret)), 'sem cabeçalho');
  assert(!(await validSignature('lixo', 'req-1', '123456', secret)), 'malformada');
  assert(!(await validSignature(`ts=1700000001,v1=${v1}`, 'req-1', '123456', secret)), 'ts trocado');
  assert(!(await validSignature(`ts=1700000000,v1=${v1}`, 'req-1', '123456', '')), 'segredo vazio');
});

Deno.test('id alfanumérico entra em minúsculas no cálculo', async () => {
  const v1 = await sign('id:abc123;request-id:req-1;ts:1700000000;');
  assert(await validSignature(`ts=1700000000,v1=${v1}`, 'req-1', 'ABC123', secret), 'deveria aceitar');
});
