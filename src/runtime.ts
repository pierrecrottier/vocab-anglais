import type { Session } from './session';
import type { SessionConfig } from './types';

/** Session en cours (en mémoire : si la page est rechargée, les réponses déjà données restent enregistrées). */
export interface Runtime {
  session: Session;
  config: SessionConfig;
  elapsedMs: number;
}

export const runtime: { current: Runtime | null } = { current: null };
