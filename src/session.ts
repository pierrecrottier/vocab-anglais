import { answer as leitnerAnswer, isDue, isUnseen } from './leitner';
import { pickNew } from './queue';
import type { Card, Exercise, Mode, Review, SessionConfig } from './types';

export const DEFAULT_CONFIG: SessionConfig = {
  durationMin: 10,
  modes: [],
  sens: [],
  themes: [],
  statuts: ['a_reviser'],
  lots: [],
  ordre: 'aleatoire',
};

export const MODE_ORDER: Mode[] = ['fr_en', 'en_fr', 'synonyme'];

/** Mode/sens : « carte à retourner » = fr_en / en_fr ; le sens ne s'applique qu'à elles. */
export function modePasses(cfg: SessionConfig, mode: Mode): boolean {
  if (mode === 'synonyme') {
    return cfg.modes.includes('synonyme') || (cfg.modes.length === 0 && cfg.sens.length === 0);
  }
  return (cfg.modes.length === 0 || cfg.modes.includes('flip')) && (cfg.sens.length === 0 || cfg.sens.includes(mode));
}

type Rng = () => number;

function shuffle<T>(arr: T[], rng: Rng): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Construit la file d'une session, dans l'ordre :
 * 1. cartes en retard (boîtes basses d'abord) ; 2. cartes dues aujourd'hui ;
 * 3. nouveaux mots dans la limite du jour (inclus dans « à réviser aujourd'hui ») ; 4. autres cartes demandées (difficiles, acquis…).
 * Les blocs 2 à 4 suivent « aléatoire » ou « ordre du Sheet ».
 */
export function buildQueue(
  cfg: SessionConfig,
  cards: Card[],
  exercises: Exercise[],
  today: string,
  newLimit: number,
  rng: Rng = Math.random,
): string[] {
  const cardById = new Map(cards.filter((c) => c.actif).map((c) => [c.id, c]));
  const eligible = (e: Exercise): boolean => {
    const c = cardById.get(e.cardId);
    return (
      e.actif && !!c && modePasses(cfg, e.mode) &&
      (cfg.themes.length === 0 || cfg.themes.includes(c.theme)) &&
      (cfg.lots.length === 0 || cfg.lots.includes(c.lot))
    );
  };
  const order = (list: Exercise[]): Exercise[] => {
    if (cfg.ordre === 'aleatoire') return shuffle(list, rng);
    const pos = (e: Exercise) => cardById.get(e.cardId)!.order * 10 + MODE_ORDER.indexOf(e.mode);
    return [...list].sort((a, b) => pos(a) - pos(b));
  };

  const all = cfg.statuts.length === 0;
  const want = (s: SessionConfig['statuts'][number]) => all || cfg.statuts.includes(s);
  const seenEligible = exercises.filter((e) => eligible(e) && !isUnseen(e));
  const selected = seenEligible.filter(
    (e) =>
      all ||
      (want('a_reviser') && isDue(e, today)) ||
      (want('difficiles') && e.failures >= 2) ||
      (want('acquis') && e.box >= 5),
  );

  const late = order(selected.filter((e) => isDue(e, today) && e.due! < today)).sort((a, b) => a.box - b.box);
  const dueToday = order(selected.filter((e) => isDue(e, today) && e.due! >= today));
  const others = order(selected.filter((e) => !isDue(e, today)));
  const fresh = want('nouveaux') || want('a_reviser') ? order(pickNew(exercises, cards, today, newLimit, eligible).exercises) : [];

  return [...late, ...dueToday, ...fresh, ...others].map((e) => e.id);
}

export interface LogEntry {
  exerciseId: string;
  cardId: string;
  mode: Mode;
  success: boolean;
  counted: boolean;
  boxBefore: number;
  boxAfter: number;
}

interface Snapshot {
  queue: string[];
  exerciseBefore: Exercise;
  rid?: number;
}

export interface SessionSummary {
  answers: number;
  firstTryTotal: number;
  firstTryCorrect: number;
  rising: LogEntry[];
  toReview: LogEntry[];
}

/** État d'une session en cours. Pur : la persistance est faite par l'appelant. */
export class Session {
  queue: string[];
  log: LogEntry[] = [];
  private history: Snapshot[] = [];
  private exMap: Map<string, Exercise>;

  constructor(
    queue: string[],
    exercises: Exercise[],
    readonly durationMs: number,
  ) {
    this.queue = [...queue];
    this.exMap = new Map(exercises.map((e) => [e.id, e]));
  }

  current(): Exercise | undefined {
    return this.queue.length ? this.exMap.get(this.queue[0]) : undefined;
  }

  finished(elapsedMs: number): boolean {
    return this.queue.length === 0 || elapsedMs >= this.durationMs;
  }

  /** Position de retour d'un mot raté : vers la fin de ce que le temps restant permet de voir. */
  private retryPosition(elapsedMs: number): number {
    const avg = this.log.length >= 3 ? Math.max(3000, elapsedMs / this.log.length) : 8000;
    const fit = Math.floor(Math.max(0, this.durationMs - elapsedMs) / avg);
    return Math.min(this.queue.length, Math.max(3, fit));
  }

  answer(success: boolean, now: Date, elapsedMs: number, cardMs: number): { exercise: Exercise; review: Review } {
    const cur = this.current();
    if (!cur) throw new Error('session terminée');
    const snap: Snapshot = { queue: [...this.queue], exerciseBefore: { ...cur } };
    const res = leitnerAnswer(cur, success, now, cardMs);
    this.queue.shift();
    this.exMap.set(res.exercise.id, res.exercise);
    if (!success) this.queue.splice(this.retryPosition(elapsedMs), 0, cur.id);
    this.log.push({
      exerciseId: cur.id, cardId: cur.cardId, mode: cur.mode, success,
      counted: res.review.counted, boxBefore: cur.box, boxAfter: res.exercise.box,
    });
    this.history.push(snap);
    return res;
  }

  /** Mémorise l'id de la révision enregistrée (nécessaire pour annuler). */
  setRid(rid: number): void {
    const last = this.history[this.history.length - 1];
    if (last) last.rid = rid;
  }

  canUndo(): boolean {
    return this.history.length > 0;
  }

  /** Annule la dernière note : file, journal et exercice reviennent exactement comme avant. */
  undo(): { exercise: Exercise; rid?: number } | null {
    const snap = this.history.pop();
    if (!snap) return null;
    this.queue = snap.queue;
    this.log.pop();
    this.exMap.set(snap.exerciseBefore.id, snap.exerciseBefore);
    return { exercise: snap.exerciseBefore, rid: snap.rid };
  }

  summary(): SessionSummary {
    const first = new Map<string, LogEntry>();
    for (const l of this.log) if (!first.has(l.exerciseId)) first.set(l.exerciseId, l);
    const firsts = [...first.values()];
    const risingMap = new Map<string, LogEntry>();
    for (const l of this.log) if (l.counted && l.boxAfter > l.boxBefore) risingMap.set(l.exerciseId, l);
    return {
      answers: this.log.length,
      firstTryTotal: firsts.length,
      firstTryCorrect: firsts.filter((l) => l.success).length,
      rising: [...risingMap.values()],
      toReview: firsts.filter((l) => !l.success),
    };
  }
}

