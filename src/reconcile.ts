import { CARD_TYPES, exercisesForCard } from './cardTypes';
import type { Card, Exercise, SyncError, SyncReport } from './types';

type Row = Record<string, string>;

const FALSE_VALUES = new Set(['non', 'no', 'false', 'faux', '0']);

export function parseActif(v: string | undefined): boolean {
  return !FALSE_VALUES.has((v ?? '').trim().toLowerCase());
}

function sameSignificant(a: Card, b: Card): boolean {
  return (
    JSON.stringify([a.content, a.theme, a.lot, a.actif]) ===
    JSON.stringify([b.content, b.theme, b.lot, b.actif])
  );
}

export interface Reconciled {
  /** Cartes à écrire (nouvelles ou changées). */
  cards: Card[];
  /** Exercices à écrire (nouveaux, ou dont seul `actif` change). */
  exercises: Exercise[];
  report: SyncReport;
}

/**
 * Compare les lignes du Sheet avec ce qui est stocké. Fonction pure.
 * - ligne en erreur : ignorée, le reste passe (une carte déjà connue reste inchangée) ;
 * - carte absente du Sheet ou actif=non : désactivée, historique conservé ;
 * - la progression d'un exercice existant n'est jamais modifiée.
 */
export function reconcile(
  rows: Row[],
  type: Card['type'],
  existingCards: Card[],
  existingExercises: Exercise[],
): Reconciled {
  const def = CARD_TYPES.find((t) => t.type === type)!;
  const known = new Map(existingCards.filter((c) => c.type === type).map((c) => [c.id, c]));
  const knownEx = new Map(existingExercises.map((e) => [e.id, e]));

  const errors: SyncError[] = [];
  const seen = new Set<string>(); // ids rencontrés (même en erreur)
  const valid = new Set<string>();
  const cards: Card[] = [];
  const exercises: Exercise[] = [];
  let added = 0;
  let modified = 0;
  let total = 0;

  rows.forEach((row, i) => {
    const rowNo = i + 2; // ligne 1 = en-têtes
    const id = (row.id ?? '').trim();
    const missing = def.required.filter((k) => !(row[k] ?? '').trim());
    if (missing.length) {
      if (id) seen.add(id);
      errors.push({ row: rowNo, id, reason: `champ obligatoire vide : ${missing.join(', ')}` });
      return;
    }
    if (valid.has(id)) {
      errors.push({ row: rowNo, id, reason: 'id en double' });
      return;
    }
    valid.add(id);
    seen.add(id);
    total++;

    const content: Record<string, string> = {};
    for (const [k, v] of Object.entries(row)) {
      if (k && !['id', 'theme', 'lot', 'actif'].includes(k)) content[k] = (v ?? '').trim();
    }
    const card: Card = {
      id,
      type,
      content,
      theme: (row.theme ?? '').trim() || def.tab,
      lot: (row.lot ?? '').trim(),
      actif: parseActif(row.actif),
      order: i,
    };

    const old = known.get(id);
    if (!old) {
      if (card.actif) added++;
    } else if (!sameSignificant(old, card)) {
      modified++;
    } else if (old.order === card.order) {
      collectExercises(card);
      return; // rien à écrire
    }
    cards.push(card);
    collectExercises(card);
  });

  let deactivated = 0;
  for (const old of known.values()) {
    if (!seen.has(old.id) && old.actif) {
      deactivated++;
      const off = { ...old, actif: false };
      cards.push(off);
      collectExercises(off);
    }
  }

  function collectExercises(card: Card): void {
    const wanted = new Set(exercisesForCard(card));
    // Exercices voulus : créés si absents, activés selon la carte.
    for (const mode of wanted) {
      const eid = `${card.id}:${mode}`;
      const ex = knownEx.get(eid);
      if (!ex) {
        exercises.push({ id: eid, cardId: card.id, mode, box: 0, due: null, successes: 0, failures: 0, actif: card.actif, stage: 0, lastCounted: null, firstSeen: null });
      } else if (ex.actif !== card.actif) {
        exercises.push({ ...ex, actif: card.actif });
      }
    }
    // Exercices existants qui ne sont plus voulus (ex. synonymes vidés) : désactivés.
    for (const ex of knownEx.values()) {
      if (ex.cardId === card.id && !wanted.has(ex.mode) && ex.actif) {
        exercises.push({ ...ex, actif: false });
      }
    }
  }

  return { cards, exercises, report: { added, modified, deactivated, errors, total } };
}
