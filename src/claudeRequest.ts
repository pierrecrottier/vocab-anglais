import { stockDays, unseenWords } from './queue';
import type { Card, Exercise } from './types';
import { hardest, wordRows } from './stats';

export const STOCK_ALERT_DAYS = 7;
const LOT_DAYS = 14;

export function nextFreeId(cards: Card[]): string {
  let max = 0;
  for (const c of cards) {
    const m = /^V-(\d+)$/.exec(c.id);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `V-${String(max + 1).padStart(4, '0')}`;
}

function fmt(n: number): string {
  return String(Math.round(n * 10) / 10).replace('.', ',');
}

/** Texte à coller dans le projet Claude pour demander un nouveau lot de vocabulaire. */
export function buildClaudeRequest(cards: Card[], exercises: Exercise[], limitPerDay: number): string {
  const stock = stockDays(exercises, cards, limitPerDay);
  const lot = Math.round(LOT_DAYS * limitPerDay);
  const themes = [...new Set(cards.filter((c) => c.actif).map((c) => c.theme))].sort((a, b) => a.localeCompare(b, 'fr'));
  const weak = hardest(wordRows(cards, exercises), 20).map((r) => r.card.content.en || r.card.content.fr);
  const present = cards.map((c) => c.content.en).filter(Boolean);
  return [
    'Génère un lot de vocabulaire pour mon Sheet.',
    `Stock : ${fmt(stock)} jours (${unseenWords(exercises, cards)} mots jamais vus).`,
    `Taille conseillée : ${lot} mots.`,
    `Premier id libre : ${nextFreeId(cards)}.`,
    `Thèmes : ${themes.join(', ') || 'aucun pour l’instant'}.`,
    `Mes points faibles : ${weak.join(', ') || 'aucun pour l’instant'}.`,
    `Mots déjà présents : ${present.join(', ') || 'aucun'}.`,
  ].join(' ');
}
