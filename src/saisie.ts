import { splitList } from './cardTypes';

export type Verdict = 'juste' | 'presque' | 'faux';

/** Minuscules, sans accents ni ponctuation, sans « to / a / an / the » initial. */
export function normalize(s: string): string {
  let t = s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’‘`]/g, "'")
    .replace(/[^a-z0-9' ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const m = /^(to|a|an|the) (.+)$/.exec(t);
  if (m) t = m[2];
  return t;
}

export function distance(a: string, b: string): number {
  const prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length];
}

/** Réponses acceptées : l'anglais de la carte, une ou plusieurs (séparées par des virgules). */
export function acceptedAnswers(content: Record<string, string>): string[] {
  return splitList(content.en);
}

/** juste : identique (casse, accents, « to » ignorés) ; presque : une petite faute de frappe ; faux sinon. */
export function check(input: string, accepted: string[]): Verdict {
  const typed = normalize(input);
  if (!typed) return 'faux';
  let best: Verdict = 'faux';
  for (const a of accepted) {
    const target = normalize(a);
    if (typed === target) return 'juste';
    const tolerance = target.length < 4 ? 0 : Math.max(1, Math.floor(target.length / 8));
    if (distance(typed, target) <= tolerance) best = 'presque';
  }
  return best;
}
