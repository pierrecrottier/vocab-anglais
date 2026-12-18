import { describe, expect, it } from 'vitest';
import { buildQueue, DEFAULT_CONFIG, modePasses, Session } from './session';
import type { Card, Exercise, SessionConfig } from './types';

const T = '2026-12-18';
const NOW = new Date(2026, 11, 18, 10);
const cfg = (o: Partial<SessionConfig> = {}): SessionConfig => ({ ...DEFAULT_CONFIG, ordre: 'sheet', ...o });
const card = (n: number, o: Partial<Card> = {}): Card => ({
  id: `V-${n}`, type: 'vocabulaire', content: {}, theme: 'A', lot: 'L1', actif: true, order: n, ...o,
});
const ex = (n: number, mode: Exercise['mode'], o: Partial<Exercise> = {}): Exercise => ({
  id: `V-${n}:${mode}`, cardId: `V-${n}`, mode, box: 0, due: null, successes: 0, failures: 0, actif: true,
  stage: 0, lastCounted: null, firstSeen: null, ...o,
});
const seen = (n: number, mode: Exercise['mode'], o: Partial<Exercise> = {}) =>
  ex(n, mode, { box: 2, due: T, firstSeen: '2026-12-01', ...o });
const rng = () => 0.3;

describe('filtres mode / sens', () => {
  it('aucun coché = tout ; le sens ne vise que les cartes à retourner', () => {
    expect(modePasses(cfg(), 'fr_en') && modePasses(cfg(), 'synonyme')).toBe(true);
    expect(modePasses(cfg({ sens: ['fr_en'] }), 'en_fr')).toBe(false);
    expect(modePasses(cfg({ sens: ['fr_en'] }), 'synonyme')).toBe(false);
    expect(modePasses(cfg({ modes: ['synonyme'] }), 'fr_en')).toBe(false);
    expect(modePasses(cfg({ modes: ['synonyme'], sens: ['fr_en'] }), 'synonyme')).toBe(true);
    expect(modePasses(cfg({ modes: ['flip'] }), 'synonyme')).toBe(false);
  });
});

describe('buildQueue', () => {
  const cards = [1, 2, 3, 4, 5, 6].map((n) => card(n));
  const exs = [
    seen(1, 'fr_en', { box: 4, due: T }),
    seen(2, 'fr_en', { box: 3, due: '2026-12-10' }),
    seen(3, 'fr_en', { box: 1, due: '2026-12-15' }),
    seen(4, 'fr_en', { box: 5, due: '2027-01-10', failures: 3 }),
    ex(5, 'fr_en'), ex(5, 'en_fr'), ex(6, 'fr_en'),
  ];

  it('retard (boîtes basses d’abord) → dû aujourd’hui → nouveaux ; pas les non dus', () => {
    expect(buildQueue(cfg({ statuts: ['a_reviser', 'nouveaux'] }), cards, exs, T, 1, rng)).toEqual([
      'V-3:fr_en', 'V-2:fr_en', 'V-1:fr_en', 'V-5:fr_en', 'V-5:en_fr',
    ]);
  });
  it('par défaut (à réviser aujourd’hui) : les dus, puis les nouveaux du jour', () => {
    expect(buildQueue(cfg(), cards, exs, T, 10, rng)).toEqual([
      'V-3:fr_en', 'V-2:fr_en', 'V-1:fr_en', 'V-5:fr_en', 'V-5:en_fr', 'V-6:fr_en',
    ]);
    expect(buildQueue(cfg(), cards, exs, T, 0, rng)).toEqual(['V-3:fr_en', 'V-2:fr_en', 'V-1:fr_en']);
  });
  it('difficiles = 2 erreurs ou plus, même non dus', () => {
    expect(buildQueue(cfg({ statuts: ['difficiles'] }), cards, exs, T, 10, rng)).toEqual(['V-4:fr_en']);
  });
  it('acquis', () => {
    expect(buildQueue(cfg({ statuts: ['acquis'] }), cards, exs, T, 10, rng)).toEqual(['V-4:fr_en']);
  });
  it('aucun statut coché = tous', () => {
    expect(buildQueue(cfg({ statuts: [] }), cards, exs, T, 10, rng)).toEqual([
      'V-3:fr_en', 'V-2:fr_en', 'V-1:fr_en', 'V-5:fr_en', 'V-5:en_fr', 'V-6:fr_en', 'V-4:fr_en',
    ]);
  });
  it('thèmes, lots et sens filtrent ; le quota de nouveaux reste global', () => {
    const cs = [card(1, { theme: 'A' }), card(2, { theme: 'B', lot: 'L2' }), card(3, { theme: 'B', lot: 'L2' })];
    const e = [ex(1, 'fr_en', { box: 1, due: '2026-12-19', firstSeen: T }), ex(2, 'fr_en'), ex(2, 'en_fr'), ex(3, 'fr_en')];
    // limite 2, 1 mot déjà introduit aujourd'hui → reste 1 : V-2 seulement
    const q = buildQueue(cfg({ statuts: ['nouveaux'], themes: ['B'], sens: ['en_fr'] }), cs, e, T, 2, rng);
    expect(q).toEqual(['V-2:en_fr']);
    expect(buildQueue(cfg({ statuts: ['nouveaux'], lots: ['L1'] }), cs, e, T, 2, rng)).toEqual([]);
  });
  it('ignore les cartes inactives', () => {
    const cs = [card(1, { actif: false })];
    expect(buildQueue(cfg(), cs, [seen(1, 'fr_en')], T, 10, rng)).toEqual([]);
  });
  it('ordre aléatoire : même contenu, le retard reste devant', () => {
    const q = buildQueue(cfg({ ordre: 'aleatoire' }), cards, exs, T, 0, () => 0.9);
    expect(q[0]).toBe('V-3:fr_en');
    expect([...q].sort()).toEqual(['V-1:fr_en', 'V-2:fr_en', 'V-3:fr_en']);
  });
});

describe('Session', () => {
  const mk = (n = 6) => {
    const exercises = Array.from({ length: n }, (_, i) => seen(i + 1, 'fr_en', { box: 2 }));
    return { exercises, s: new Session(exercises.map((e) => e.id), exercises, 10 * 60_000) };
  };

  it('une réussite avance la file ; une erreur remet le mot plus loin, sans effet sur la boîte au retour', () => {
    const { s } = mk(8);
    const ko = s.answer(false, NOW, 5_000, 4_000);
    expect(ko.exercise.box).toBe(1);
    expect(s.queue).toHaveLength(8);
    expect(s.queue.indexOf('V-1:fr_en')).toBeGreaterThan(0);
    // on avance jusqu'au retour du mot
    while (s.current()!.id !== 'V-1:fr_en') s.answer(true, NOW, 10_000, 3_000);
    const retry = s.answer(true, NOW, 20_000, 3_000);
    expect(retry.review.counted).toBe(false);
    expect(retry.exercise.box).toBe(1);
    expect(s.queue.includes('V-1:fr_en')).toBe(false);
  });
  it('un mot raté revient tant qu’il n’est pas réussi', () => {
    const { s } = mk(2);
    s.answer(false, NOW, 0, 1000);
    s.answer(true, NOW, 0, 1000);
    expect(s.current()!.id).toBe('V-1:fr_en');
    s.answer(false, NOW, 0, 1000);
    expect(s.queue).toEqual(['V-1:fr_en']);
    s.answer(true, NOW, 0, 1000);
    expect(s.finished(0)).toBe(true);
  });
  it('fin au bout du temps ou quand la file est vide', () => {
    const { s } = mk(3);
    expect(s.finished(599_999)).toBe(false);
    expect(s.finished(600_000)).toBe(true);
  });
  it('le retour d’un raté vise la fin de ce que le temps permet de voir (file longue)', () => {
    const exercises = Array.from({ length: 200 }, (_, i) => seen(i + 1, 'fr_en'));
    const s = new Session(exercises.map((e) => e.id), exercises, 5 * 60_000);
    s.answer(false, NOW, 0, 1000); // 8 s/carte par défaut → ~37 cartes
    const pos = s.queue.indexOf('V-1:fr_en');
    expect(pos).toBeGreaterThan(20);
    expect(pos).toBeLessThan(60);
  });
  it('annuler restaure file, exercice et journal exactement', () => {
    const { s, exercises } = mk(4);
    const before = { queue: [...s.queue], cur: { ...s.current()! } };
    const r = s.answer(false, NOW, 0, 1000);
    s.setRid(42);
    expect(s.log).toHaveLength(1);
    const u = s.undo()!;
    expect(u.exercise).toEqual(before.cur);
    expect(u.rid).toBe(42);
    expect(s.queue).toEqual(before.queue);
    expect(s.log).toHaveLength(0);
    expect(s.canUndo()).toBe(false);
    expect(s.current()).toEqual(exercises[0]);
    // on peut rejouer : la réponse compte à nouveau
    expect(s.answer(true, NOW, 0, 1000).review.counted).toBe(true);
    expect(r.exercise.box).toBe(1);
  });
  it('annulations successives', () => {
    const { s } = mk(4);
    s.answer(true, NOW, 0, 1); s.answer(false, NOW, 0, 1); s.answer(true, NOW, 0, 1);
    s.undo(); s.undo();
    expect(s.log).toHaveLength(1);
    expect(s.queue[0]).toBe('V-2:fr_en');
  });
  it('bilan : score du premier coup, mots qui montent, mots à retravailler', () => {
    const { s } = mk(3);
    s.answer(true, NOW, 0, 1);  // V-1 monte 2→3
    s.answer(false, NOW, 0, 1); // V-2 raté
    s.answer(true, NOW, 0, 1);  // V-3 monte
    while (s.current()) s.answer(true, NOW, 0, 1); // retry de V-2 (non compté)
    const sum = s.summary();
    expect(sum).toMatchObject({ firstTryTotal: 3, firstTryCorrect: 2 });
    expect(sum.rising.map((l) => l.exerciseId)).toEqual(['V-1:fr_en', 'V-3:fr_en']);
    expect(sum.toReview.map((l) => l.exerciseId)).toEqual(['V-2:fr_en']);
  });
});
