import { describe, expect, it } from 'vitest';
import { backupDue, makeBackup, parseBackup } from './backup';

describe('sauvegarde', () => {
  const data = { cards: [], exercises: [{ id: 'a', box: 1 }], reviews: [], favorites: [], prefs: {} } as never;
  it('aller-retour', () => {
    const b = parseBackup(JSON.stringify(makeBackup(data)));
    expect(b.exercises).toHaveLength(1);
  });
  it('refuse les mauvais fichiers avec un message clair', () => {
    expect(() => parseBackup('pas du json')).toThrow('JSON');
    expect(() => parseBackup('{"app":"autre"}')).toThrow('pas une sauvegarde');
    expect(() => parseBackup(JSON.stringify({ app: 'vocab-anglais', version: 99 }))).toThrow('Version');
    expect(() => parseBackup(JSON.stringify({ app: 'vocab-anglais', version: 1, cards: [] }))).toThrow('incomplète');
  });
  it('rappel hebdomadaire', () => {
    const now = 10 * 86_400_000;
    expect(backupDue(null, true, now)).toBe(true);
    expect(backupDue(null, false, now)).toBe(false);
    expect(backupDue(now - 6 * 86_400_000, true, now)).toBe(false);
    expect(backupDue(now - 7 * 86_400_000, true, now)).toBe(true);
  });
});
