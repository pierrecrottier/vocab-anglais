import { addDays, dayOf, MAX_BOX } from './leitner';
import type { Card, Exercise, Review } from './types';

/** Une réponse laissée ouverte (téléphone posé) ne compte pas plus de 2 min. */
const MAX_REVIEW_MS = 120_000;

export function reviewDay(r: Review): string {
  return dayOf(new Date(r.at));
}

export function minutesOn(reviews: Review[], day: string): number {
  let ms = 0;
  for (const r of reviews) if (reviewDay(r) === day) ms += Math.min(r.durationMs, MAX_REVIEW_MS);
  return ms / 60_000;
}

/** Lundi → dimanche de la semaine du jour donné. */
export function weekDays(today: string): string[] {
  const [y, m, d] = today.split('-').map(Number);
  const dow = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7; // lundi = 0
  const monday = addDays(today, -dow);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

/** Jours d'affilée avec au moins une révision. Aujourd'hui pas encore fait ne casse pas la série. */
export function streak(reviews: Review[], today: string): number {
  const days = new Set(reviews.map(reviewDay));
  let day = days.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (days.has(day)) { n++; day = addDays(day, -1); }
  return n;
}

export function boxDistribution(exercises: Exercise[]): number[] {
  const counts = Array<number>(MAX_BOX + 1).fill(0);
  for (const e of exercises) if (e.actif) counts[Math.min(e.box, MAX_BOX)]++;
  return counts;
}

/** Part de réussites parmi les réponses qui ont compté, depuis un jour donné. */
export function successRate(reviews: Review[], fromDay: string): number | null {
  const rs = reviews.filter((r) => r.counted && reviewDay(r) >= fromDay);
  return rs.length ? rs.filter((r) => r.success).length / rs.length : null;
}

const MODE_RANK = { fr_en: 0, en_fr: 1, synonyme: 2 } as const;

export interface WordRow {
  card: Card;
  exercises: Exercise[];
  failures: number;
  status: 'nouveau' | 'en_cours' | 'acquis';
}

export function wordRows(cards: Card[], exercises: Exercise[]): WordRow[] {
  const by = new Map<string, Exercise[]>();
  for (const e of exercises) {
    if (!by.has(e.cardId)) by.set(e.cardId, []);
    by.get(e.cardId)!.push(e);
  }
  return cards.map((card) => {
    const all = by.get(card.id) ?? [];
    const act = all.filter((e) => e.actif);
    const used = (act.length ? act : all).slice().sort((a, b) => MODE_RANK[a.mode] - MODE_RANK[b.mode]);
    const unseen = used.every((e) => e.box === 0 && !e.firstSeen);
    const acquired = used.length > 0 && used.every((e) => e.box >= MAX_BOX);
    return {
      card,
      exercises: used,
      failures: all.reduce((n, e) => n + e.failures, 0),
      status: unseen ? 'nouveau' : acquired ? 'acquis' : 'en_cours',
    };
  });
}

export function hardest(rows: WordRow[], n: number): WordRow[] {
  return rows
    .filter((r) => r.failures > 0)
    .sort((a, b) => b.failures - a.failures || a.card.order - b.card.order)
    .slice(0, n);
}

export const DEFAULT_CARD_MS = 8000;

/** Rythme réel : durée moyenne d'une carte (300 dernières réponses), bornée pour rester réaliste. */
export function avgCardMs(reviews: Review[]): number {
  const recent = reviews.filter((r) => r.kind !== 'acquis' && r.durationMs > 0).slice(-300);
  if (recent.length < 5) return DEFAULT_CARD_MS;
  const mean = recent.reduce((n, r) => n + Math.min(r.durationMs, 30_000), 0) / recent.length;
  return Math.min(20_000, Math.max(4_000, mean));
}

/** Mots (cartes actives) vus pour la première fois cette semaine, du lundi à aujourd'hui. */
export function weekWords(cards: Card[], exercises: Exercise[], today: string): Card[] {
  const days = weekDays(today);
  const monday = days[0];
  const first = new Map<string, string>();
  for (const e of exercises) {
    if (!e.firstSeen) continue;
    const cur = first.get(e.cardId);
    if (!cur || e.firstSeen < cur) first.set(e.cardId, e.firstSeen);
  }
  return cards
    .filter((c) => c.actif && (first.get(c.id) ?? '') >= monday && (first.get(c.id) ?? '') <= today && first.has(c.id))
    .sort((a, b) => a.order - b.order);
}

/** Fautes d'orthographe par mot (réécriture) : séparé des erreurs du Leitner. */
export function spellingFaults(reviews: Review[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const r of reviews) {
    if (r.kind === 'saisie' && r.cardId && r.verdict !== 'juste') m.set(r.cardId, (m.get(r.cardId) ?? 0) + 1);
  }
  return m;
}
