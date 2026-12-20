import { describe, expect, it } from 'vitest';
import { buildQueue, DEFAULT_CONFIG, homeConfig, modePasses, Session } from './session';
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
  it('en cours : tous les vus des boîtes 1 à 4, dus ou non, difficiles ou non, sans les acquis ni les nouveaux', () => {
    const more = [...exs, seen(6, 'en_fr', { box: 4, due: '2027-01-05', failures: 5 })];
    expect(buildQueue(cfg({ statuts: ['en_cours'] }), cards, more, T, 10, rng)).toEqual([
      'V-3:fr_en', 'V-2:fr_en', 'V-1:fr_en', 'V-6:en_fr',
    ]);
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
    expect(u.exercises).toEqual([before.cur]);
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

describe('Session : mettre en acquis', () => {
  const trio = () => {
    const exercises = [
      seen(1, 'fr_en', { box: 2 }), seen(1, 'en_fr', { box: 1, failures: 2 }), seen(1, 'synonyme', { box: 3 }),
      seen(2, 'fr_en', { box: 2 }),
    ];
    return { exercises, s: new Session(['V-1:fr_en', 'V-2:fr_en', 'V-1:en_fr', 'V-1:synonyme'], exercises, 600_000) };
  };
  it('tous les exercices du mot passent en boîte 5 (retour 21 j) et quittent la file', () => {
    const { s } = trio();
    const r = s.acquire(NOW, 2500);
    expect(r.exercises.map((e) => [e.id, e.box, e.due])).toEqual([
      ['V-1:fr_en', 5, '2027-01-08'], ['V-1:en_fr', 5, '2027-01-08'], ['V-1:synonyme', 5, '2027-01-08'],
    ]);
    expect(r.exercises[1].failures).toBe(2); // compteurs inchangés
    expect(s.queue).toEqual(['V-2:fr_en']);
    expect(r.review).toMatchObject({ kind: 'acquis', counted: false, durationMs: 2500 });
    expect(s.summary().rising.map((l) => l.exerciseId)).toEqual(['V-1:fr_en']);
  });
  it('annuler restaure les trois exercices et la file exactement', () => {
    const { s, exercises } = trio();
    const queue = [...s.queue];
    s.acquire(NOW, 1);
    s.setRid(7);
    const u = s.undo()!;
    expect(u.rid).toBe(7);
    expect(u.exercises).toEqual([exercises[0], exercises[1], exercises[2]]);
    expect(s.queue).toEqual(queue);
    expect(s.log).toHaveLength(0);
  });
});


describe('buildQueue : remplir le temps', () => {
  const cards = Array.from({ length: 30 }, (_, i) => card(i + 1));
  const fresh = cards.flatMap((c) => [ex(c.order, 'fr_en'), ex(c.order, 'en_fr')]);
  const due = [seen(100, 'fr_en'), seen(101, 'fr_en')];
  const cs = [...cards, card(100), card(101)];
  it('sans remplissage : limite du jour stricte', () => {
    expect(buildQueue(cfg({ fill: false }), cs, [...due, ...fresh], T, 2, rng, { fillMs: 600_000, avgMs: 10_000 })).toHaveLength(2 + 4);
  });
  it('avec remplissage : des mots entiers sont ajoutés jusqu’à couvrir la durée', () => {
    const q = buildQueue(cfg(), cs, [...due, ...fresh], T, 2, rng, { fillMs: 120_000, avgMs: 10_000 }); // 12 exercices visés
    expect(q).toHaveLength(12);
    expect(q.slice(0, 2)).toEqual(['V-100:fr_en', 'V-101:fr_en']);
    expect(q.slice(2)).toEqual(['V-1', 'V-2', 'V-3', 'V-4', 'V-5'].flatMap((v) => [`${v}:fr_en`, `${v}:en_fr`]));
  });
  it('ne dépasse jamais le stock disponible', () => {
    const q = buildQueue(cfg(), cs, [...due, ...fresh], T, 2, rng, { fillMs: 3_600_000, avgMs: 5_000 });
    expect(q).toHaveLength(2 + 60);
  });
  it('déjà assez de cartes dues : pas de mots en plus de la limite', () => {
    const many = Array.from({ length: 30 }, (_, i) => seen(200 + i, 'fr_en'));
    const mc = [...cards, ...many.map((e) => card(Number(e.cardId.slice(2))))];
    const q = buildQueue(cfg(), mc, [...many, ...fresh], T, 2, rng, { fillMs: 120_000, avgMs: 10_000 });
    expect(q).toHaveLength(30 + 4);
  });
});

describe('session de l’accueil', () => {
  it('exclut FR → EN, garde EN → FR et synonyme', () => {
    const c = homeConfig(10);
    expect(modePasses(c, 'fr_en')).toBe(false);
    expect(modePasses(c, 'en_fr')).toBe(true);
    expect(modePasses(c, 'synonyme')).toBe(true);
    const cs = [card(1), card(2)];
    const e = [seen(1, 'fr_en'), seen(1, 'en_fr'), seen(1, 'synonyme'), ex(2, 'fr_en'), ex(2, 'en_fr')];
    expect(buildQueue(c, cs, e, T, 10, rng)).toEqual(expect.arrayContaining(['V-1:en_fr', 'V-1:synonyme', 'V-2:en_fr']));
    expect(buildQueue(c, cs, e, T, 10, rng).some((id) => id.endsWith(':fr_en'))).toBe(false);
  });
});
