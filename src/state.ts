import { getAll, getSetting, setSetting } from './db';
import { DEFAULT_CONFIG } from './session';
import { getLastSync } from './sync';
import type { Card, Exercise, FavoriteSession, LastSync, Review, SessionConfig } from './types';

export interface Prefs {
  newPerDay: number;
  goalMinutes: number;
  backupReminder: boolean;
  lastBackup: number | null;
  lastConfig: SessionConfig | null;
}

export const DEFAULT_PREFS: Prefs = {
  newPerDay: 10,
  goalMinutes: 10,
  backupReminder: true,
  lastBackup: null,
  lastConfig: null,
};

export const state = {
  cards: [] as Card[],
  exercises: [] as Exercise[],
  reviews: [] as Review[],
  favorites: [] as FavoriteSession[],
  prefs: { ...DEFAULT_PREFS } as Prefs,
  lastSync: undefined as LastSync | undefined,
  syncing: false,
  syncError: '',
};

export async function loadState(): Promise<void> {
  const [cards, exercises, reviews, favorites, prefs, lastSync] = await Promise.all([
    getAll<Card>('cards'),
    getAll<Exercise>('exercises'),
    getAll<Review>('reviews'),
    getAll<FavoriteSession>('favorites'),
    getSetting<Partial<Prefs>>('prefs'),
    getLastSync(),
  ]);
  cards.sort((a, b) => a.order - b.order);
  Object.assign(state, { cards, exercises, reviews, favorites, lastSync });
  state.prefs = { ...DEFAULT_PREFS, ...prefs };
  if (state.prefs.lastConfig) state.prefs.lastConfig = { ...DEFAULT_CONFIG, ...state.prefs.lastConfig };
}

export async function savePrefs(patch: Partial<Prefs>): Promise<void> {
  state.prefs = { ...state.prefs, ...patch };
  await setSetting('prefs', state.prefs);
}

export function applyExercise(ex: Exercise): void {
  const i = state.exercises.findIndex((e) => e.id === ex.id);
  if (i >= 0) state.exercises[i] = ex;
  else state.exercises.push(ex);
}

export function cardOf(id: string): Card | undefined {
  return state.cards.find((c) => c.id === id);
}

export function activeCards(): Card[] {
  return state.cards.filter((c) => c.actif);
}
