import { describe, expect, it } from 'vitest';
import { avgCardMs, boxDistribution, hardest, minutesOn, streak, successRate, weekDays, wordRows } from './stats';
import type { Card, Exercise, Review } from './types';

const rv = (day: string, ms = 60_000, o: Partial<Review> = {}): Review => ({
  exerciseId: 'x', at: new Date(`${day}T12:00:00`).toISOString(), success: true, mode: 'fr_en',
  durationMs: ms, counted: true, before: {} as Exercise, ...o,
});

describe('stats', () => {
  it('minutes du jour, avec plafond par réponse', () => {
    expect(minutesOn([rv('2026-12-18', 30_000), rv('2026-12-18', 90_000), rv('2026-12-17')], '2026-12-18')).toBe(2);
    expect(minutesOn([rv('2026-12-18', 3_600_000)], '2026-12-18')).toBe(2);
  });
  it('semaine du lundi au dimanche', () => {
    expect(weekDays('2026-12-18')).toEqual(['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20']);
    expect(weekDays('2026-12-20')[0]).toBe('2026-12-14');
    expect(weekDays('2026-12-14')[6]).toBe('2026-12-20');
  });
  it('série : jours d’affilée, aujourd’hui non fait ne casse pas', () => {
    const r = [rv('2026-12-15'), rv('2026-12-16'), rv('2026-12-17')];
    expect(streak(r, '2026-12-17')).toBe(3);
    expect(streak(r, '2026-12-18')).toBe(3);
    expect(streak(r, '2026-12-19')).toBe(0);
    expect(streak([...r, rv('2026-12-18')], '2026-12-18')).toBe(4);
    expect(streak([rv('2026-12-10'), rv('2026-12-17')], '2026-12-18')).toBe(1);
    expect(streak([], '2026-12-18')).toBe(0);
  });
  it('taux de réussite : seulement les réponses comptées', () => {
    const r = [rv('2026-12-18'), rv('2026-12-18', 1, { success: false }), rv('2026-12-18', 1, { counted: false, success: false })];
    expect(successRate(r, '2026-12-12')).toBe(0.5);
    expect(successRate([], '2026-12-12')).toBeNull();
  });

  const cards: Card[] = [1, 2, 3].map((n) => ({ id: `V-${n}`, type: 'vocabulaire', content: {}, theme: 't', lot: '', actif: true, order: n }));
  const e = (n: number, mode: Exercise['mode'], o: Partial<Exercise>): Exercise => ({
    id: `V-${n}:${mode}`, cardId: `V-${n}`, mode, box: 0, due: null, successes: 0, failures: 0, actif: true, ...o,
  });
  const exs = [
    e(1, 'fr_en', {}), e(1, 'en_fr', {}),
    e(2, 'fr_en', { box: 5, firstSeen: 'x' }), e(2, 'en_fr', { box: 5, firstSeen: 'x', failures: 1 }),
    e(3, 'fr_en', { box: 2, firstSeen: 'x', failures: 4 }), e(3, 'en_fr', { box: 0 }),
  ];
  it('statut des mots, répartition par boîte, plus difficiles', () => {
    const rows = wordRows(cards, exs);
    expect(rows.map((r) => r.status)).toEqual(['nouveau', 'acquis', 'en_cours']);
    expect(boxDistribution(exs)).toEqual([3, 0, 1, 0, 0, 2]);
    expect(hardest(rows, 5).map((r) => [r.card.id, r.failures])).toEqual([['V-3', 4], ['V-2', 1]]);
  });
});

describe('rythme', () => {
  it('8 s par défaut, puis la moyenne réelle, bornée', () => {
    expect(avgCardMs([])).toBe(8000);
    const r = (ms: number) => rv('2026-12-18', ms);
    expect(avgCardMs(Array.from({ length: 10 }, () => r(6000)))).toBe(6000);
    expect(avgCardMs(Array.from({ length: 10 }, () => r(500)))).toBe(4000);
    expect(avgCardMs(Array.from({ length: 10 }, () => r(90_000)))).toBe(20000);
  });
});

import { spellingFaults, weekWords } from './stats';

describe('mots de la semaine et fautes d’orthographe', () => {
  const c = (n: number, o: Partial<Card> = {}): Card => ({ id: `V-${n}`, type: 'vocabulaire', content: {}, theme: 't', lot: '', actif: true, order: n, ...o });
  const e = (n: number, seen: string | null, mode: Exercise['mode'] = 'fr_en'): Exercise => ({
    id: `V-${n}:${mode}`, cardId: `V-${n}`, mode, box: seen ? 1 : 0, due: null, successes: 0, failures: 0, actif: true, firstSeen: seen,
  });
  it('vus pour la première fois du lundi à aujourd’hui, actifs seulement', () => {
    const cards = [c(1), c(2), c(3), c(4, { actif: false }), c(5), c(6)];
    const exs = [
      e(1, '2026-12-14'), e(1, '2026-12-17', 'en_fr'),   // lundi → dans la semaine
      e(2, '2026-12-13'), e(2, '2026-12-16', 'en_fr'),   // 1er exercice vu dimanche dernier → hors semaine
      e(3, '2026-12-18'),                                // aujourd'hui
      e(4, '2026-12-15'),                                // inactif
      e(5, null),                                        // jamais vu
    ];
    expect(weekWords(cards, exs, '2026-12-18').map((x) => x.id)).toEqual(['V-1', 'V-3']);
    expect(weekWords(cards, exs, '2026-12-20').map((x) => x.id)).toEqual(['V-1', 'V-3']);
    expect(weekWords(cards, exs, '2026-12-21').map((x) => x.id)).toEqual([]); // nouvelle semaine
  });
  it('fautes : séparées, seules les saisies non justes comptent', () => {
    const r = (o: Partial<Review>): Review => ({ ...rv('2026-12-18'), ...o });
    const m = spellingFaults([
      r({ kind: 'saisie', cardId: 'V-1', verdict: 'faux' }), r({ kind: 'saisie', cardId: 'V-1', verdict: 'presque' }),
      r({ kind: 'saisie', cardId: 'V-1', verdict: 'juste' }), r({ kind: 'saisie', cardId: 'V-2', verdict: 'juste' }),
      r({ success: false }),
    ]);
    expect(m.get('V-1')).toBe(2);
    expect(m.has('V-2')).toBe(false);
  });
});
