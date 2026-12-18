import { describe, expect, it } from 'vitest';
import { buildClaudeRequest, nextFreeId } from './claudeRequest';
import type { Card, Exercise } from './types';

const card = (id: string, en: string, o: Partial<Card> = {}): Card => ({
  id, type: 'vocabulaire', content: { en, fr: 'x' }, theme: 'Maison', lot: '', actif: true, order: 0, ...o,
});
const ex = (cardId: string, o: Partial<Exercise> = {}): Exercise => ({
  id: `${cardId}:fr_en`, cardId, mode: 'fr_en', box: 0, due: null, successes: 0, failures: 0, actif: true, ...o,
});

describe('demande à Claude', () => {
  const cards = [card('V-0007', 'big'), card('V-0030', 'sink', { theme: 'Cuisine' }), card('X-1', 'odd', { actif: false })];
  const exs = [ex('V-0007', { box: 2, firstSeen: 'd', failures: 3 }), ex('V-0030')];
  it('prochain id libre', () => {
    expect(nextFreeId(cards)).toBe('V-0031');
    expect(nextFreeId([])).toBe('V-0001');
  });
  it('contient stock, taille de lot, id, thèmes, points faibles et mots présents (inactifs compris)', () => {
    const t = buildClaudeRequest(cards, exs, 10);
    expect(t).toContain('Stock : 0,1 jours');
    expect(t).toContain('Taille conseillée : 140 mots.');
    expect(t).toContain('Premier id libre : V-0031.');
    expect(t).toContain('Thèmes : Cuisine, Maison.');
    expect(t).toContain('Mes points faibles : big.');
    expect(t).toContain('Mots déjà présents : big, sink, odd.');
  });
});
