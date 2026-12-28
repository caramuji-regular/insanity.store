// Tarefas de envio usadas por mais de uma função: rastreio e tarefas periódicas.
import type { SupabaseClient } from '@supabase/supabase-js';
import { keepAlive, me, MeError } from './melhorenvio.ts';

type TrackingEntry = Record<string, unknown> & { status?: string };

/** Consulta o rastreio no Melhor Envio e aplica no banco. Devolve o resultado por etiqueta. */
export async function trackShipments(admin: SupabaseClient, ids: string[]): Promise<Record<string, unknown>> {
  if (!ids.length) return {};
  const data = await me<Record<string, TrackingEntry>>(admin, '/api/v2/me/shipment/tracking', { orders: ids });
  const out: Record<string, unknown> = {};
  for (const id of ids) {
    const t = data?.[id];
    if (!t || typeof t !== 'object') continue;
    const { data: r, error } = await admin.rpc('shipment_apply_status', {
      p_me_order_id: id, p_data: t, p_event: `tracking.${String(t.status ?? '')}`.slice(0, 40), p_source: 'consulta',
    });
    if (error) throw new MeError(500, `aplicar rastreio: ${error.code}`);
    out[id] = r;
  }
  return out;
}

/**
 * Tarefas periódicas, disparadas aos poucos pelas próprias chamadas da loja (sem guardar
 * chave de servidor em agendador): renovar o token 1x por dia e atualizar o rastreio de
 * até 50 etiquetas em andamento 1x por hora. Falhas só vão para o log.
 */
export async function periodicJobs(admin: SupabaseClient): Promise<void> {
  try {
    const { data: tokenDue } = await admin.rpc('me_job_due', { p_name: 'token', p_every: '1 day' });
    if (tokenDue) await keepAlive(admin);
    const { data: trackDue } = await admin.rpc('me_job_due', { p_name: 'tracking', p_every: '1 hour' });
    if (trackDue) {
      const { data: ids } = await admin.rpc('shipments_to_track', { p_limit: 50 });
      if (Array.isArray(ids) && ids.length) await trackShipments(admin, ids as string[]);
    }
  } catch (e) {
    console.warn('melhor envio: tarefa periódica falhou', e instanceof MeError ? `${e.code} ${e.status}` : 'erro');
  }
}

/** Roda depois da resposta, quando o ambiente permite. */
export function background(p: Promise<unknown>): void {
  // deno-lint-ignore no-explicit-any
  const rt = (globalThis as any).EdgeRuntime;
  if (rt?.waitUntil) rt.waitUntil(p);
  else p.catch(() => {});
}
