import type { Exercise, Review } from './types';

/** Jours avant retour, par boîte (1 à 4). */
const INTERVALS: Record<number, number> = { 1: 1, 2: 2, 3: 4, 4: 8 };
/** Boîte 5 (acquis) : 21 j, puis 45 j, puis 90 j pour toujours. */
const ACQUIRED_INTERVALS = [21, 45, 90];
export const MAX_BOX = 5;

export type Status = 'nouveau' | 'en_cours' | 'acquis';

/** Jour local AAAA-MM-JJ. */
export function dayOf(now: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

/** Ajoute des jours calendaires à un jour AAAA-MM-JJ (insensible à l'heure d'été). */
export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

export function statusOf(ex: Exercise): Status {
  if (ex.box >= MAX_BOX) return 'acquis';
  if (ex.box >= 1) return 'en_cours';
  return 'nouveau';
}

/** Jamais répondu. */
export function isUnseen(ex: Exercise): boolean {
  return ex.box === 0 && !ex.firstSeen;
}

/** À réviser aujourd'hui (ou en retard). Un exercice jamais vu n'est pas « dû » : il est nouveau. */
export function isDue(ex: Exercise, today: string): boolean {
  return ex.box >= 1 && ex.due !== null && ex.due <= today;
}

export interface AnswerResult {
  exercise: Exercise;
  review: Review;
}

/**
 * Applique une réponse. Règles :
 * - seule la première réponse du jour compte pour la boîte ; les suivantes sont journalisées sans effet ;
 * - erreur : boîte 1, retour demain, toujours ;
 * - réussite sur une carte due : +1 boîte ; un nouveau mot réussi entre en boîte 1 ;
 * - réussite en avance : aucun changement de boîte ni de date ;
 * - boîte 5 : retour à 21 j, puis 45 j, puis 90 j.
 */
export function answer(ex: Exercise, success: boolean, now: Date, durationMs = 0): AnswerResult {
  const today = dayOf(now);
  const before: Exercise = { ...ex };
  const base = { exerciseId: ex.id, at: now.toISOString(), success, mode: ex.mode, durationMs, before };

  if (ex.lastCounted === today) {
    return { exercise: { ...ex }, review: { ...base, counted: false } };
  }

  const next: Exercise = { ...ex, lastCounted: today, firstSeen: ex.firstSeen ?? today };
  const wasDue = ex.box === 0 || isDue(ex, today);

  if (!success) {
    next.box = 1;
    next.due = addDays(today, INTERVALS[1]);
    next.stage = 0;
    next.failures = ex.failures + 1;
  } else {
    next.successes = ex.successes + 1;
    if (ex.box === 0) {
      next.box = 1;
      next.due = addDays(today, INTERVALS[1]);
    } else if (wasDue) {
      if (ex.box >= MAX_BOX) {
        next.stage = Math.min((ex.stage ?? 0) + 1, ACQUIRED_INTERVALS.length - 1);
        next.due = addDays(today, ACQUIRED_INTERVALS[next.stage]);
      } else {
        next.box = ex.box + 1;
        if (next.box === MAX_BOX) {
          next.stage = 0;
          next.due = addDays(today, ACQUIRED_INTERVALS[0]);
        } else {
          next.due = addDays(today, INTERVALS[next.box]);
        }
      }
    }
    // réussite en avance : box et due inchangés
  }
  return { exercise: next, review: { ...base, counted: true } };
}

/** Met directement un exercice en acquis (boîte 5, premier retour dans 21 jours). Compteurs inchangés. */
export function markAcquired(ex: Exercise, now: Date): Exercise {
  const today = dayOf(now);
  return {
    ...ex, box: MAX_BOX, stage: 0, due: addDays(today, ACQUIRED_INTERVALS[0]),
    lastCounted: today, firstSeen: ex.firstSeen ?? today,
  };
}

/** « Annuler la dernière note » : l'état exact d'avant. */
export function undo(review: Review): Exercise {
  if (!review.before) throw new Error('rien à annuler pour cette réponse');
  return { ...review.before };
}
