import { answer as leitnerAnswer, isDue, isUnseen, markAcquired } from './leitner';
import { pickNew, type Group } from './queue';
import type { Card, Exercise, Mode, Review, SessionConfig } from './types';

export const DEFAULT_CONFIG: SessionConfig = {
  durationMin: 10,
  modes: [],
  sens: [],
  themes: [],
  statuts: ['a_reviser'],
  lots: [],
  ordre: 'aleatoire',
  fill: true,
};

/** Session du bouton de l'accueil : FR → EN et synonymes seulement (pas d'EN → FR). */
export function homeConfig(durationMin: number): SessionConfig {
  return { ...DEFAULT_CONFIG, durationMin, modes: ['flip', 'synonyme'], sens: ['fr_en'], dailyNew: true };
}

export const MODE_ORDER: Mode[] = ['fr_en', 'en_fr', 'synonyme'];

/** Mode/sens : « carte à retourner » = fr_en / en_fr ; le sens ne s'applique qu'à elles. */
export function modePasses(cfg: SessionConfig, mode: Mode): boolean {
  if (mode === 'synonyme') {
    return cfg.modes.includes('synonyme') || (cfg.modes.length === 0 && cfg.sens.length === 0);
  }
  return (cfg.modes.length === 0 || cfg.modes.includes('flip')) && (cfg.sens.length === 0 || cfg.sens.includes(mode));
}

type Rng = () => number;

/** Générateur déterministe : un même graine redonne la même suite. */
function seeded(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Hasard réparti entre les thèmes : on pioche à tour de rôle un mot dans chaque thème (thèmes et mots mélangés). */
export function balancedRandom(groups: Group[], rng: Rng): Group[] {
  const byTheme = new Map<string, Group[]>();
  for (const g of groups) {
    if (!byTheme.has(g.card.theme)) byTheme.set(g.card.theme, []);
    byTheme.get(g.card.theme)!.push(g);
  }
  const lists = shuffle([...byTheme.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, l]) => l), rng).map((l) => shuffle(l, rng));
  const out: Group[] = [];
  for (let i = 0; lists.some((l) => i < l.length); i++) for (const l of lists) if (i < l.length) out.push(l[i]);
  return out;
}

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
  /** Pour remplir le temps : durée visée et durée estimée par carte. */
  pace: { fillMs: number; avgMs: number } | null = null,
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
      (want('en_cours') && e.box >= 1 && e.box < 5) ||
      (want('difficiles') && e.failures >= 2) ||
      (want('acquis') && e.box >= 5),
  );

  const late = order(selected.filter((e) => isDue(e, today) && e.due! < today)).sort((a, b) => a.box - b.box);
  const dueToday = order(selected.filter((e) => isDue(e, today) && e.due! >= today));
  const others = order(selected.filter((e) => !isDue(e, today)));
  // Même graine pour les deux tirages ci-dessous : le tirage « au-delà de la limite » prolonge exactement le premier.
  const seed = Math.floor(rng() * 4294967296);
  const orderWords = cfg.dailyNew ? (g: Group[]) => balancedRandom(g, seeded(seed)) : undefined;
  let freshList: Exercise[] = [];
  if (want('nouveaux') || want('a_reviser')) {
    freshList = pickNew(exercises, cards, today, newLimit, eligible, orderWords).exercises;
    if (cfg.fill !== false && pace) {
      // La limite du jour ne remplit pas toujours le temps : on ajoute des mots entiers, dans l'ordre du Sheet.
      const base = late.length + dueToday.length + others.length;
      const wanted = Math.ceil(pace.fillMs / pace.avgMs);
      if (base + freshList.length < wanted) {
        const have = new Set(freshList.map((e) => e.id));
        let total = base + freshList.length;
        const extra = pickNew(exercises, cards, today, Number.MAX_SAFE_INTEGER, eligible, orderWords).exercises.filter((e) => !have.has(e.id));
        let lastCard = '';
        for (const e of extra) {
          if (e.cardId !== lastCard && total >= wanted) break; // on finit le mot commencé
          lastCard = e.cardId;
          freshList.push(e);
          total++;
        }
      }
    }
  }
  // Bouton de l'accueil : on garde l'ordre du tirage (thèmes alternés) et on passe par type d'exercice :
  // tous les FR → EN, puis (les EN → FR), puis les synonymes. Un nouveau mot est donc toujours vu en FR → EN d'abord.
  const fresh = cfg.dailyNew
    ? MODE_ORDER.flatMap((m) => freshList.filter((e) => e.mode === m))
    : order(freshList);

  const sequence = [...late, ...dueToday, ...fresh, ...others];
  // Bouton de l'accueil : les synonymes passent toujours après les FR → EN, pour les mots déjà vus comme pour les nouveaux
  // (le reste de l'ordre — retard, jour, nouveaux — est conservé à l'intérieur de chaque groupe).
  const ordered = cfg.dailyNew
    ? [...sequence.filter((e) => e.mode !== 'synonyme'), ...sequence.filter((e) => e.mode === 'synonyme')]
    : sequence;
  return ordered.map((e) => e.id);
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
  /** États d'avant de tous les exercices modifiés (l'exercice courant en premier). */
  before: Exercise[];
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
    const snap: Snapshot = { queue: [...this.queue], before: [{ ...cur }] };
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

  /**
   * « Mettre en acquis » : tous les exercices actifs du mot passent en boîte 5,
   * et le mot sort de la file. Renvoie les exercices modifiés (l'exercice courant en premier).
   */
  acquire(now: Date, cardMs: number): { exercises: Exercise[]; review: Review } {
    const cur = this.current();
    if (!cur) throw new Error('session terminée');
    const group = [cur, ...[...this.exMap.values()].filter((e) => e.cardId === cur.cardId && e.id !== cur.id && e.actif)];
    const before = group.map((e) => ({ ...e }));
    const snap: Snapshot = { queue: [...this.queue], before };
    const changed = group.map((e) => markAcquired(e, now));
    for (const e of changed) this.exMap.set(e.id, e);
    this.queue = this.queue.filter((id) => this.exMap.get(id)?.cardId !== cur.cardId);
    this.log.push({
      exerciseId: cur.id, cardId: cur.cardId, mode: cur.mode, success: true,
      counted: true, boxBefore: cur.box, boxAfter: changed[0].box,
    });
    this.history.push(snap);
    const review: Review = {
      exerciseId: cur.id, at: now.toISOString(), success: true, mode: cur.mode, durationMs: cardMs,
      counted: false, before: before[0], siblingsBefore: before.slice(1), kind: 'acquis',
    };
    return { exercises: changed, review };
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
  undo(): { exercises: Exercise[]; rid?: number } | null {
    const snap = this.history.pop();
    if (!snap) return null;
    this.queue = snap.queue;
    this.log.pop();
    for (const e of snap.before) this.exMap.set(e.id, e);
    return { exercises: snap.before, rid: snap.rid };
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

