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
  /** Réussites faites en boîte 5 : 0 → prochain retour à 45 j, 1 → 90 j. Absent = 0. */
  stage?: number;
  /** Jour de la dernière réponse qui a compté pour la boîte. Absent = jamais. */
  lastCounted?: string | null;
  /** Jour de la toute première réponse. Absent = jamais vu. */
  firstSeen?: string | null;
}

export interface Review {
  rid?: number;
  exerciseId: string;
  at: string; // ISO
  success: boolean;
  mode: Mode;
  durationMs: number;
  /** Faux pour une réponse supplémentaire du jour (aucun effet sur la boîte). */
  counted: boolean;
  /** État exact de l'exercice avant cette réponse, pour « Annuler ». Absent pour une saisie. */
  before?: Exercise;
  /** « Mettre en acquis » : état des autres exercices du mot avant l'action. */
  siblingsBefore?: Exercise[];
  kind?: 'acquis' | 'saisie';
  /** Saisie (réécriture) : aucun effet sur le Leitner. */
  cardId?: string;
  typed?: string;
  verdict?: 'juste' | 'presque' | 'faux';
}

export type StatutFilter = 'a_reviser' | 'nouveaux' | 'en_cours' | 'difficiles' | 'acquis';

/** Filtres d'une session. Une liste vide = tous. */
export interface SessionConfig {
  durationMin: number; // 5 à 60, pas de 5
  /** flip = carte à retourner. */
  modes: ('flip' | 'synonyme')[];
  sens: ('fr_en' | 'en_fr')[];
  themes: string[];
  statuts: StatutFilter[];
  lots: string[];
  ordre: 'aleatoire' | 'sheet';
  /** Compléter avec de nouveaux mots (au-delà de la limite du jour) pour remplir la durée choisie. */
  fill: boolean;
  /**
   * Nouveaux mots du jour : tirés au hasard dans le stock en alternant les thèmes,
   * et toujours demandés en FR → EN avant le synonyme. Utilisé par le bouton de l'accueil.
   */
  dailyNew?: boolean;
}

export interface FavoriteSession {
  name: string;
  config: SessionConfig;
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
