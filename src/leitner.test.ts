import { describe, expect, it } from 'vitest';
import { addDays, answer, dayOf, isDue, markAcquired, statusOf, undo } from './leitner';
import type { Exercise } from './types';

const D = (s: string, h = 10) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, h); };
const ex = (o: Partial<Exercise> = {}): Exercise => ({
  id: 'V-1:fr_en', cardId: 'V-1', mode: 'fr_en', box: 0, due: null, successes: 0, failures: 0, actif: true,
  stage: 0, lastCounted: null, firstSeen: null, ...o,
});

describe('dates', () => {
  it('dayOf / addDays, fin de mois, d’année et changement d’heure', () => {
    expect(dayOf(new Date(2026, 11, 18, 23, 59))).toBe('2026-12-18');
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2026-02-27', 2)).toBe('2026-03-01');
    expect(addDays('2026-03-28', 2)).toBe('2026-03-30');
    expect(addDays('2026-10-24', 2)).toBe('2026-10-26');
  });
});

describe('réponse sur une carte due : +1 boîte, bon délai', () => {
  const cases: [number, number, number, number][] = [
    // boîte avant, boîte après, jours, stage après
    [1, 2, 2, 0],
    [2, 3, 4, 0],
    [3, 4, 8, 0],
    [4, 5, 21, 0],
    [5, 5, 45, 1],
  ];
  for (const [from, to, days, stage] of cases) {
    it(`boîte ${from} → ${to}, retour dans ${days} j`, () => {
      const e = ex({ box: from, due: '2026-12-18', firstSeen: '2026-12-01', lastCounted: '2026-12-10', stage: from === 5 ? 0 : 0 });
      const { exercise } = answer(e, true, D('2026-12-18'));
      expect(exercise).toMatchObject({ box: to, due: addDays('2026-12-18', days), stage, successes: 1 });
    });
  }

  it('boîte 5 : 21 j, puis 45 j, puis 90 j, puis 90 j pour toujours, jamais retiré', () => {
    let e = ex({ box: 4, due: '2026-01-01', firstSeen: '2025-12-01' });
    let day = '2026-01-01';
    const seen: number[] = [];
    for (let i = 0; i < 5; i++) {
      e = answer(e, true, D(day)).exercise;
      expect(e.box).toBe(5);
      const gap = (new Date(e.due! + 'T00:00:00Z').getTime() - new Date(day + 'T00:00:00Z').getTime()) / 86_400_000;
      seen.push(gap);
      day = e.due!;
    }
    expect(seen).toEqual([21, 45, 90, 90, 90]);
  });

  it('le retard ne change rien : le délai part du jour de la réponse', () => {
    const e = ex({ box: 2, due: '2026-12-10', firstSeen: '2026-12-01' });
    expect(answer(e, true, D('2026-12-18')).exercise).toMatchObject({ box: 3, due: '2026-12-22' });
  });
});

describe('erreur : retour en boîte 1, toujours', () => {
  for (const box of [1, 2, 3, 4, 5]) {
    it(`depuis la boîte ${box}`, () => {
      const e = ex({ box, due: '2026-12-18', firstSeen: '2026-12-01', stage: box === 5 ? 1 : 0 });
      const { exercise } = answer(e, false, D('2026-12-18'));
      expect(exercise).toMatchObject({ box: 1, due: '2026-12-19', stage: 0, failures: 1 });
      expect(statusOf(exercise)).toBe('en_cours');
    });
  }
  it('un acquis raté redevient en cours', () => {
    expect(statusOf(ex({ box: 5 }))).toBe('acquis');
    expect(statusOf(answer(ex({ box: 5, due: '2026-12-18', firstSeen: '2026-01-01' }), false, D('2026-12-18')).exercise)).toBe('en_cours');
  });
});

describe('nouveau mot', () => {
  it('réussi ou raté : boîte 1, retour demain, vu pour la première fois', () => {
    for (const ok of [true, false]) {
      const { exercise } = answer(ex(), ok, D('2026-12-18'));
      expect(exercise).toMatchObject({ box: 1, due: '2026-12-19', firstSeen: '2026-12-18', lastCounted: '2026-12-18' });
    }
    expect(statusOf(ex())).toBe('nouveau');
  });
});

describe('seule la première réponse du jour compte', () => {
  it('raté puis réussi dans la même journée : la boîte reste celle de l’erreur', () => {
    const e = ex({ box: 3, due: '2026-12-18', firstSeen: '2026-12-01' });
    const first = answer(e, false, D('2026-12-18', 9));
    const retry = answer(first.exercise, true, D('2026-12-18', 9));
    expect(first.review.counted).toBe(true);
    expect(retry.review.counted).toBe(false);
    expect(retry.exercise).toEqual(first.exercise);
    expect(retry.exercise).toMatchObject({ box: 1, failures: 1, successes: 0 });
  });
  it('réussi puis raté le même jour : aucun effet de la 2e réponse', () => {
    const e = ex({ box: 1, due: '2026-12-18', firstSeen: '2026-12-01' });
    const ok = answer(e, true, D('2026-12-18', 9));
    const ko = answer(ok.exercise, false, D('2026-12-18', 20));
    expect(ko.exercise).toEqual(ok.exercise);
    expect(ko.exercise.box).toBe(2);
  });
  it('le lendemain, ça recompte', () => {
    const e = ex({ box: 1, due: '2026-12-18', firstSeen: '2026-12-01', lastCounted: '2026-12-17' });
    expect(answer(e, true, D('2026-12-18')).review.counted).toBe(true);
  });
  it('la réponse non comptée est quand même journalisée', () => {
    const e = ex({ box: 2, due: '2026-12-18', firstSeen: '2026-12-01', lastCounted: '2026-12-18' });
    const r = answer(e, true, D('2026-12-18'), 1234);
    expect(r.review).toMatchObject({ exerciseId: e.id, success: true, counted: false, durationMs: 1234, mode: 'fr_en' });
  });
});

describe('révision en avance (carte pas due)', () => {
  const early = () => ex({ box: 3, due: '2026-12-22', firstSeen: '2026-12-01', lastCounted: '2026-12-18', successes: 4 });
  it('une réussite ne fait pas monter et ne change pas la date', () => {
    const e = { ...early(), lastCounted: '2026-12-17' };
    expect(isDue(e, '2026-12-18')).toBe(false);
    const { exercise } = answer(e, true, D('2026-12-18'));
    expect(exercise).toMatchObject({ box: 3, due: '2026-12-22', successes: 5 });
  });
  it('une erreur fait quand même redescendre', () => {
    const e = { ...early(), lastCounted: '2026-12-17' };
    expect(answer(e, false, D('2026-12-18')).exercise).toMatchObject({ box: 1, due: '2026-12-19', failures: 1 });
  });
  it('en boîte 5 aussi : réussite en avance sans effet', () => {
    const e = ex({ box: 5, due: '2027-01-08', stage: 0, firstSeen: '2026-12-01' });
    expect(answer(e, true, D('2026-12-18')).exercise).toMatchObject({ box: 5, due: '2027-01-08', stage: 0 });
  });
});

describe('annuler la dernière note', () => {
  it('restaure exactement l’état précédent (tous les champs)', () => {
    const cases = [
      ex(),
      ex({ box: 2, due: '2026-12-18', firstSeen: '2026-12-01', lastCounted: '2026-12-10', successes: 3, failures: 1 }),
      ex({ box: 5, due: '2026-12-18', stage: 1, firstSeen: '2026-01-01', successes: 9 }),
    ];
    for (const e of cases) for (const ok of [true, false]) {
      const r = answer(e, ok, D('2026-12-18'));
      expect(undo(r.review)).toEqual(e);
    }
  });
  it('annuler puis répondre à nouveau compte de nouveau (lastCounted restauré)', () => {
    const e = ex({ box: 2, due: '2026-12-18', firstSeen: '2026-12-01' });
    const wrong = answer(e, false, D('2026-12-18'));
    const restored = undo(wrong.review);
    const right = answer(restored, true, D('2026-12-18'));
    expect(right.exercise).toMatchObject({ box: 3, failures: 0 });
    expect(right.review.counted).toBe(true);
  });
  it('annuler une réponse non comptée restaure aussi l’état', () => {
    const e = ex({ box: 2, due: '2026-12-18', firstSeen: '2026-12-01', lastCounted: '2026-12-18' });
    expect(undo(answer(e, true, D('2026-12-18')).review)).toEqual(e);
  });
  it('ne mute jamais l’exercice d’origine', () => {
    const e = ex({ box: 2, due: '2026-12-18', firstSeen: '2026-12-01' });
    const copy = { ...e };
    answer(e, true, D('2026-12-18'));
    expect(e).toEqual(copy);
  });
});

describe('compatibilité : exercices enregistrés avant l’étape 3 (champs absents)', () => {
  it('fonctionne sans stage / lastCounted / firstSeen', () => {
    const old: Exercise = { id: 'V-9:en_fr', cardId: 'V-9', mode: 'en_fr', box: 0, due: null, successes: 0, failures: 0, actif: true };
    expect(answer(old, true, D('2026-12-18')).exercise).toMatchObject({ box: 1, firstSeen: '2026-12-18' });
    const acq: Exercise = { ...old, box: 5, due: '2026-12-18' };
    expect(answer(acq, true, D('2026-12-18')).exercise).toMatchObject({ box: 5, due: '2027-02-01', stage: 1 });
  });
});

describe('mettre en acquis', () => {
  it('boîte 5, retour à 21 j, puis le cycle normal 45 j', () => {
    const a = markAcquired(ex({ box: 2, due: '2026-12-18', firstSeen: '2026-12-01', failures: 3, successes: 1 }), D('2026-12-18'));
    expect(a).toMatchObject({ box: 5, stage: 0, due: '2027-01-08', failures: 3, successes: 1 });
    expect(statusOf(a)).toBe('acquis');
    expect(answer(a, true, D('2027-01-08')).exercise).toMatchObject({ box: 5, due: '2027-02-22' });
  });
  it('un mot nouveau est marqué vu', () => {
    expect(markAcquired(ex(), D('2026-12-18'))).toMatchObject({ box: 5, firstSeen: '2026-12-18' });
  });
});
