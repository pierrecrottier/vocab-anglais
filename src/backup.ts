import type { Card, Exercise, FavoriteSession, Review } from './types';

export const BACKUP_VERSION = 1;

export interface Backup {
  app: 'vocab-anglais';
  version: number;
  exportedAt: string;
  cards: Card[];
  exercises: Exercise[];
  reviews: Review[];
  favorites: FavoriteSession[];
  prefs: unknown;
}

export function makeBackup(data: Omit<Backup, 'app' | 'version' | 'exportedAt'>, now = new Date()): Backup {
  return { app: 'vocab-anglais', version: BACKUP_VERSION, exportedAt: now.toISOString(), ...data };
}

/** Vérifie qu'un fichier est bien une sauvegarde exploitable ; lève une erreur lisible sinon. */
export function parseBackup(text: string): Backup {
  let o: unknown;
  try { o = JSON.parse(text); } catch { throw new Error("Ce fichier n'est pas un JSON valide."); }
  const b = o as Partial<Backup>;
  if (!b || b.app !== 'vocab-anglais') throw new Error("Ce fichier n'est pas une sauvegarde de cette appli.");
  if (typeof b.version !== 'number' || b.version > BACKUP_VERSION) throw new Error('Version de sauvegarde inconnue.');
  for (const k of ['cards', 'exercises', 'reviews', 'favorites'] as const) {
    if (!Array.isArray(b[k])) throw new Error(`Sauvegarde incomplète (« ${k} » manquant).`);
  }
  for (const e of b.exercises!) {
    if (typeof e?.id !== 'string' || typeof e.box !== 'number') throw new Error('Sauvegarde invalide (exercices).');
  }
  return b as Backup;
}

export function backupDue(lastBackup: number | null, hasProgress: boolean, now = Date.now()): boolean {
  if (!hasProgress) return false;
  return lastBackup === null || now - lastBackup >= 7 * 86_400_000;
}
