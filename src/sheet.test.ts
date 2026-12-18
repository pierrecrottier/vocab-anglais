import { describe, expect, it } from 'vitest';
import { parseCsv } from './sheet';

describe('parseCsv', () => {
  it('gère guillemets, virgules et retours à la ligne', () => {
    expect(parseCsv('a,b\n"x, y","il dit ""ok"""\n"l1\nl2",\n')).toEqual([
      ['a', 'b'],
      ['x, y', 'il dit "ok"'],
      ['l1\nl2', ''],
    ]);
  });
});
