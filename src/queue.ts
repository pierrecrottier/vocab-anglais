import { isDue, isUnseen } from './leitner';
import type { Card, Exercise } from './types';

/**
 * Exercices à réviser : en retard d'abord, puis ceux du jour ;
 * dans chaque groupe, des boîtes basses aux hautes.
 */
export function dueExercises(exercises: Exercise[], today: string): Exercise[] {
  return exercises
    .filter((e) => e.actif && isDue(e, today))
    .sort((a, b) => {
      const lateA = a.due! < today ? 0 : 1;
      const lateB = b.due! < today ? 0 : 1;
      return lateA - lateB || a.box - b.box || a.due!.localeCompare(b.due!) || a.id.localeCompare(b.id);
    });
}

export interface Group {
  card: Card;
  exs: Exercise[];
}

function groupByActiveCard(exercises: Exercise[], cards: Card[]): Group[] {
  const byId = new Map(cards.filter((c) => c.actif).map((c) => [c.id, { card: c, exs: [] as Exercise[] }]));
  for (const e of exercises) if (e.actif) byId.get(e.cardId)?.exs.push(e);
  return [...byId.values()].filter((g) => g.exs.length > 0);
}

/** Un mot est introduit le jour de la première réponse à l'un de ses exercices. */
function introducedOn(g: Group): string | null {
  const days = g.exs.map((e) => e.firstSeen).filter((d): d is string => !!d);
  return days.length ? days.sort()[0] : null;
}

export interface NewPick {
  /** Exercices nouveaux à servir (ordre du Sheet). */
  exercises: Exercise[];
  /** Mots déjà introduits aujourd'hui. */
  introducedToday: number;
  /** Mots nouveaux encore autorisés aujourd'hui. */
  remaining: number;
}

/**
 * Nouveaux mots du jour, dans la limite quotidienne (comptée en mots, pas en exercices).
 * Les exercices pas encore vus d'un mot déjà introduit sont toujours servis.
 */
export function pickNew(
  exercises: Exercise[],
  cards: Card[],
  today: string,
  limit: number,
  /** Filtre de session : le quota reste global, seul le choix est restreint. */
  eligible: (e: Exercise) => boolean = () => true,
  /** Ordre dans lequel tirer les mots jamais vus (par défaut : ordre du Sheet). Doit être déterministe. */
  orderWords: (unseen: Group[]) => Group[] = (g) => g,
): NewPick {
  const groups = groupByActiveCard(exercises, cards).sort((a, b) => a.card.order - b.card.order);
  const introducedToday = groups.filter((g) => introducedOn(g) === today).length;
  let remaining = Math.max(0, limit - introducedToday);
  const picked: Exercise[] = [];
  // Exercices pas encore vus d'un mot déjà introduit : toujours servis, hors quota.
  for (const g of groups) {
    if (introducedOn(g) !== null) picked.push(...g.exs.filter((e) => isUnseen(e) && eligible(e)));
  }
  // Mots jamais vus : dans la limite du jour, dans l'ordre demandé.
  for (const g of orderWords(groups.filter((x) => introducedOn(x) === null))) {
    if (remaining <= 0) break;
    const mine = g.exs.filter(eligible);
    if (mine.length) {
      remaining--;
      picked.push(...mine);
    }
  }
  return { exercises: picked, introducedToday, remaining };
}

/** Mots actifs jamais vus. */
export function unseenWords(exercises: Exercise[], cards: Card[]): number {
  return groupByActiveCard(exercises, cards).filter((g) => introducedOn(g) === null).length;
}

/** Jauge d'accueil : stock de mots non introduits ÷ limite par jour. */
export function stockDays(exercises: Exercise[], cards: Card[], limitPerDay: number): number {
  return limitPerDay > 0 ? unseenWords(exercises, cards) / limitPerDay : Infinity;
}
