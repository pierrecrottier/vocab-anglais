import { expect, it } from 'vitest';
import { timeAgo } from './time';

it('formate la durée en français', () => {
  const now = 1_000_000_000_000;
  expect(timeAgo(now - 20_000, now)).toBe("à l'instant");
  expect(timeAgo(now - 5 * 60_000, now)).toBe('il y a 5 min');
  expect(timeAgo(now - 2 * 3_600_000, now)).toBe('il y a 2 h');
  expect(timeAgo(now - 3 * 86_400_000, now)).toBe('il y a 3 j');
});
