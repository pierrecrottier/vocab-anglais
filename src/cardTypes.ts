import type { Card, CardType, Mode } from './types';

/** Valeurs séparées par des virgules : « large, huge » → ['large','huge']. */
export function splitList(s: string | undefined): string[] {
  return (s ?? '').split(',').map((x) => x.trim()).filter(Boolean);
}

export interface CardTypeDef {
  type: CardType;
  /** Onglet du Google Sheet. */
  tab: string;
  /** Colonnes obligatoires. */
  required: string[];
  /** Exercices créés pour une carte de ce type. */
  exercisesFor(content: Record<string, string>): Mode[];
}

/**
 * Ajouter un type de carte = une entrée ici + un composant question/réponse.
 * La V1 n'utilise que le vocabulaire.
 */
export const CARD_TYPES: CardTypeDef[] = [
  {
    type: 'vocabulaire',
    tab: 'Vocabulaire',
    required: ['id', 'fr', 'en'],
    exercisesFor: (c) => {
      const modes: Mode[] = ['fr_en', 'en_fr'];
      if (splitList(c.synonymes).length > 0) modes.push('synonyme');
      return modes;
    },
  },
];

export function exercisesForCard(card: Pick<Card, 'type' | 'content'>): Mode[] {
  const def = CARD_TYPES.find((t) => t.type === card.type);
  return def ? def.exercisesFor(card.content) : [];
}
