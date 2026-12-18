export type CardType = 'vocabulaire';
export type Mode = 'fr_en' | 'en_fr' | 'synonyme';

/** Carte = contenu venant du Sheet. Jamais de progression ici. */
export interface Card {
  id: string;
  type: CardType;
  content: Record<string, string>;
  theme: string;
  lot: string;
  actif: boolean;
  /** Position dans le Sheet (pour « ordre du Sheet »). */
  order: number;
}

/** Exercice = ce à quoi la progression s'attache. id = `${cardId}:${mode}`. */
export interface Exercise {
  id: string;
  cardId: string;
  mode: Mode;
  box: number; // 0 = nouveau
  due: string | null; // AAAA-MM-JJ, null tant que jamais vu
  successes: number;
  failures: number;
  actif: boolean;
}

export interface Review {
  rid?: number;
  exerciseId: string;
  at: string; // ISO
  success: boolean;
  mode: Mode;
  durationMs: number;
}

export interface FavoriteSession {
  name: string;
  filters: Record<string, unknown>;
}

export interface SyncError {
  row: number;
  id: string;
  reason: string;
}

export interface SyncReport {
  added: number;
  modified: number;
  deactivated: number;
  errors: SyncError[];
  total: number; // cartes valides lues
}

export interface LastSync {
  at: number; // ms epoch
  report: SyncReport;
}
