import { CARD_TYPES } from './cardTypes';
import { getAll, getSetting, putMany, setSetting } from './db';
import { reconcile } from './reconcile';
import { fetchTab } from './sheet';
import type { Card, Exercise, LastSync, SyncReport } from './types';

export type SyncResult =
  | { ok: true; report: SyncReport; at: number }
  | { ok: false; error: string };

/** Lit le Sheet et met à jour la copie locale. En cas d'échec, la copie locale reste intacte. */
export async function syncNow(now = Date.now()): Promise<SyncResult> {
  const total: SyncReport = { added: 0, modified: 0, deactivated: 0, errors: [], total: 0 };
  try {
    for (const def of CARD_TYPES) {
      const rows = await fetchTab(def.tab);
      if (rows.length && def.required.some((k) => !(k in rows[0]))) {
        throw new Error(`Onglet « ${def.tab} » : colonnes obligatoires introuvables`);
      }
      const [cards, exercises] = await Promise.all([getAll<Card>('cards'), getAll<Exercise>('exercises')]);
      const r = reconcile(rows, def.type, cards, exercises);
      await putMany([
        { store: 'cards', items: r.cards },
        { store: 'exercises', items: r.exercises },
      ]);
      total.added += r.report.added;
      total.modified += r.report.modified;
      total.deactivated += r.report.deactivated;
      total.total += r.report.total;
      total.errors.push(...r.report.errors);
    }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
  await setSetting('lastSync', { at: now, report: total } satisfies LastSync);
  return { ok: true, report: total, at: now };
}

export function getLastSync(): Promise<LastSync | undefined> {
  return getSetting<LastSync>('lastSync');
}
