import { describe, expect, it } from 'vitest';
import { acceptedAnswers, check, distance, normalize } from './saisie';

describe('saisie', () => {
  it('normalise casse, accents, ponctuation, to/a/an/the', () => {
    expect(normalize('  To   Succeed! ')).toBe('succeed');
    expect(normalize('a sink')).toBe('sink');
    expect(normalize('It’s raining cats and dogs.')).toBe("it's raining cats and dogs");
    expect(normalize('well-known')).toBe('well known');
    expect(normalize('to')).toBe('to');
  });
  it('distance de Levenshtein', () => {
    expect(distance('succeed', 'succed')).toBe(1);
    expect(distance('abc', 'abc')).toBe(0);
    expect(distance('', 'ab')).toBe(2);
    expect(distance('kitten', 'sitting')).toBe(3);
  });
  it('juste / presque / faux', () => {
    const ok = ['to succeed'];
    expect(check('succeed', ok)).toBe('juste');
    expect(check('To Succeed', ok)).toBe('juste');
    expect(check('sucseed', ok)).toBe('presque');
    expect(check('succed', ok)).toBe('presque');
    expect(check('manage', ok)).toBe('faux');
    expect(check('', ok)).toBe('faux');
    expect(check('   ', ok)).toBe('faux');
  });
  it('mots courts : exacts seulement', () => {
    expect(check('bog', ['big'])).toBe('faux');
    expect(check('big', ['big'])).toBe('juste');
  });
  it('plusieurs réponses acceptées (virgules)', () => {
    const a = acceptedAnswers({ en: 'to give up, to quit' });
    expect(a).toEqual(['to give up', 'to quit']);
    expect(check('quit', a)).toBe('juste');
    expect(check('give up', a)).toBe('juste');
    expect(check('quitt', a)).toBe('presque');
  });
  it('expressions : une faute de frappe tolérée sur une longue phrase', () => {
    expect(check("it's rainning cats and dogs", ["it's raining cats and dogs"])).toBe('presque');
  });
});
