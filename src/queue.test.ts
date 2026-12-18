import { describe, expect, it } from 'vitest';
import { dueExercises, pickNew, stockDays, unseenWords } from './queue';
import type { Card, Exercise } from './types';

const T = '2026-12-18';
const card = (n: number, o: Partial<Card> = {}): Card => ({
  id: `V-${n}`, type: 'vocabulaire', content: {}, theme: 'x', lot: '', actif: true, order: n, ...o,
});
const ex = (n: number, mode: Exercise['mode'], o: Partial<Exercise> = {}): Exercise => ({
  id: `V-${n}:${mode}`, cardId: `V-${n}`, mode, box: 0, due: null, successes: 0, failures: 0, actif: true,
  stage: 0, lastCounted: null, firstSeen: null, ...o,
});
const seen = (n: number, mode: Exercise['mode'], o: Partial<Exercise> = {}) =>
  ex(n, mode, { box: 1, due: T, firstSeen: '2026-12-01', ...o });

describe('dueExercises : retard d’abord, des boîtes basses aux hautes', () => {
  it('ordonne retard (boîte croissante) puis jour même (boîte croissante)', () => {
    const list = [
      seen(1, 'fr_en', { box: 4, due: T }),
      seen(2, 'fr_en', { box: 2, due: '2026-12-10' }),
      seen(3, 'fr_en', { box: 1, due: T }),
      seen(4, 'fr_en', { box: 5, due: '2026-12-17' }),
      seen(5, 'fr_en', { box: 1, due: '2026-12-17' }),
    ];
    expect(dueExercises(list, T).map((e) => e.cardId)).toEqual(['V-5', 'V-2', 'V-4', 'V-3', 'V-1']);
  });
  it('exclut les pas dus, les nouveaux et les inactifs', () => {
    const list = [
      seen(1, 'fr_en', { due: '2026-12-19' }),
      ex(2, 'fr_en'),
      seen(3, 'fr_en', { actif: false }),
      seen(4, 'fr_en'),
    ];
    expect(dueExercises(list, T).map((e) => e.cardId)).toEqual(['V-4']);
  });
});

describe('pickNew : limite quotidienne en mots', () => {
  const cards = [1, 2, 3, 4].map((n) => card(n));
  const all = cards.flatMap((_c, i) => [ex(i + 1, 'fr_en'), ex(i + 1, 'en_fr')]);

  it('prend N mots dans l’ordre du Sheet, avec tous leurs exercices', () => {
    const r = pickNew(all, cards, T, 2);
    expect(r.exercises.map((e) => e.id)).toEqual(['V-1:fr_en', 'V-1:en_fr', 'V-2:fr_en', 'V-2:en_fr']);
    expect(r.remaining).toBe(0);
  });
  it('déduit les mots déjà introduits aujourd’hui', () => {
    const list = all.map((e) => (e.id === 'V-1:fr_en' ? { ...e, box: 1, due: '2026-12-19', firstSeen: T } : e));
    const r = pickNew(list, cards, T, 2);
    // V-1 introduit : son exercice restant est servi sans consommer de quota ; 1 nouveau mot de plus (V-2)
    expect(r.introducedToday).toBe(1);
    expect(r.exercises.map((e) => e.id)).toEqual(['V-1:en_fr', 'V-2:fr_en', 'V-2:en_fr']);
  });
  it('limite atteinte : plus de nouveaux mots', () => {
    const list = all.map((e) => (e.cardId <= 'V-2' ? { ...e, box: 1, due: '2026-12-19', firstSeen: T } : e));
    expect(pickNew(list, cards, T, 2).exercises).toEqual([]);
  });
  it('un mot introduit hier ne consomme pas le quota d’aujourd’hui', () => {
    const list = all.map((e) => (e.cardId === 'V-1' ? { ...e, box: 1, due: T, firstSeen: '2026-12-17' } : e));
    const r = pickNew(list, cards, T, 1);
    expect(r.introducedToday).toBe(0);
    expect(r.exercises.map((e) => e.cardId)).toEqual(['V-2', 'V-2']);
  });
  it('exercice ajouté plus tard à un mot connu (ex. synonyme) : servi hors quota', () => {
    const cs = [card(1), card(2)];
    const list = [seen(1, 'fr_en', { due: '2026-12-30' }), ex(1, 'synonyme'), ex(2, 'fr_en')];
    const r = pickNew(list, cs, T, 1);
    expect(r.exercises.map((e) => e.id)).toEqual(['V-1:synonyme', 'V-2:fr_en']);
  });
  it('ignore les cartes et exercices inactifs', () => {
    const cs = [card(1, { actif: false }), card(2)];
    const list = [ex(1, 'fr_en', { actif: false }), ex(2, 'fr_en'), ex(2, 'en_fr', { actif: false })];
    expect(pickNew(list, cs, T, 5).exercises.map((e) => e.id)).toEqual(['V-2:fr_en']);
  });
  it('limite 0 : aucun nouveau', () => {
    expect(pickNew(all, cards, T, 0).exercises).toEqual([]);
  });
});

describe('stock de nouveaux mots', () => {
  it('compte les mots jamais vus et divise par la limite', () => {
    const cards = [1, 2, 3, 4, 5].map((n) => card(n));
    const list = [seen(1, 'fr_en'), ...[2, 3, 4, 5].flatMap((n) => [ex(n, 'fr_en'), ex(n, 'en_fr')])];
    expect(unseenWords(list, cards)).toBe(4);
    expect(stockDays(list, cards, 2)).toBe(2);
    expect(stockDays(list, cards, 10)).toBeCloseTo(0.4);
  });
});
