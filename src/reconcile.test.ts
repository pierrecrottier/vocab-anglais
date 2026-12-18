import { describe, expect, it } from 'vitest';
import { reconcile } from './reconcile';
import type { Card, Exercise } from './types';

const row = (o: Record<string, string>) => ({
  id: '', fr: '', en: '', synonymes: '', theme: '', lot: '', actif: 'oui', ...o,
});

describe('reconcile', () => {
  it('crée 2 exercices, +1 synonyme si rempli, thème vide → nom de l’onglet', () => {
    const r = reconcile(
      [row({ id: 'V-1', fr: 'grand', en: 'big', synonymes: 'large, huge' }), row({ id: 'V-2', fr: 'a', en: 'b' })],
      'vocabulaire', [], [],
    );
    expect(r.report).toMatchObject({ added: 2, modified: 0, errors: [], total: 2 });
    expect(r.exercises.map((e) => e.id).sort()).toEqual(['V-1:en_fr', 'V-1:fr_en', 'V-1:synonyme', 'V-2:en_fr', 'V-2:fr_en']);
    expect(r.cards[0].theme).toBe('Vocabulaire');
    expect(r.exercises.every((e) => e.box === 0 && e.due === null)).toBe(true);
  });

  it('ignore les lignes en erreur et garde le reste', () => {
    const r = reconcile(
      [row({ id: 'V-1', fr: 'a', en: 'b' }), row({ id: 'V-2', fr: '', en: 'x' }), row({ id: 'V-1', fr: 'c', en: 'd' }), row({ id: '', fr: 'e', en: 'f' })],
      'vocabulaire', [], [],
    );
    expect(r.report.total).toBe(1);
    expect(r.report.errors.map((e) => [e.row, e.reason])).toEqual([
      [3, 'champ obligatoire vide : fr'],
      [4, 'id en double'],
      [5, 'champ obligatoire vide : id'],
    ]);
    expect(r.cards.map((c) => c.content.fr)).toEqual(['a']);
  });

  const existing = (): { cards: Card[]; ex: Exercise[] } => {
    const first = reconcile([row({ id: 'V-1', fr: 'grand', en: 'big' })], 'vocabulaire', [], []);
    const ex = first.exercises.map((e) => ({ ...e, box: 3, successes: 5, due: '2026-12-20' }));
    return { cards: first.cards, ex };
  };

  it('corriger un mot : modifié, progression intacte (aucun exercice réécrit)', () => {
    const { cards, ex } = existing();
    const r = reconcile([row({ id: 'V-1', fr: 'grand(e)', en: 'big' })], 'vocabulaire', cards, ex);
    expect(r.report).toMatchObject({ added: 0, modified: 1, deactivated: 0 });
    expect(r.exercises).toEqual([]);
  });

  it('inchangé : rien à écrire, même si l’ordre bouge sans compter comme modifié', () => {
    const { cards, ex } = existing();
    const same = reconcile([row({ id: 'V-1', fr: 'grand', en: 'big' })], 'vocabulaire', cards, ex);
    expect(same.cards).toEqual([]);
    const moved = reconcile([row({ id: 'V-0', fr: 'x', en: 'y' }), row({ id: 'V-1', fr: 'grand', en: 'big' })], 'vocabulaire', cards, ex);
    expect(moved.report).toMatchObject({ added: 1, modified: 0 });
  });

  it('actif=non ou ligne supprimée : désactivé, historique conservé ; réactivation possible', () => {
    const { cards, ex } = existing();
    const off = reconcile([row({ id: 'V-1', fr: 'grand', en: 'big', actif: 'non' })], 'vocabulaire', cards, ex);
    expect(off.cards[0].actif).toBe(false);
    expect(off.exercises.every((e) => !e.actif && e.box === 3 && e.successes === 5)).toBe(true);

    const gone = reconcile([], 'vocabulaire', cards, ex);
    expect(gone.report.deactivated).toBe(1);
    expect(gone.exercises.every((e) => !e.actif && e.box === 3)).toBe(true);

    const back = reconcile([row({ id: 'V-1', fr: 'grand', en: 'big' })], 'vocabulaire', off.cards, off.exercises.map((e) => ({ ...e })));
    expect(back.exercises.every((e) => e.actif && e.box === 3)).toBe(true);
  });

  it('une ligne en erreur sur une carte connue ne la désactive pas', () => {
    const { cards, ex } = existing();
    const r = reconcile([row({ id: 'V-1', fr: 'grand', en: '' })], 'vocabulaire', cards, ex);
    expect(r.report.errors).toHaveLength(1);
    expect(r.report.deactivated).toBe(0);
    expect(r.cards).toEqual([]);
  });

  it('synonymes remplis plus tard : nouvel exercice ; vidés : exercice désactivé', () => {
    const { cards, ex } = existing();
    const add = reconcile([row({ id: 'V-1', fr: 'grand', en: 'big', synonymes: 'large' })], 'vocabulaire', cards, ex);
    expect(add.exercises.map((e) => e.id)).toEqual(['V-1:synonyme']);
    const withSyn = [...ex, ...add.exercises];
    const clear = reconcile([row({ id: 'V-1', fr: 'grand', en: 'big' })], 'vocabulaire', add.cards, withSyn);
    expect(clear.exercises).toMatchObject([{ id: 'V-1:synonyme', actif: false }]);
  });
});
