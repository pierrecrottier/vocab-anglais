import { backupDue, makeBackup, parseBackup } from './backup';
import { buildClaudeRequest } from './claudeRequest';
import { replaceAll } from './db';
import { dayOf } from './leitner';
import { rerender } from './router';
import { loadState, savePrefs, state } from './state';
import { syncNow } from './sync';
import { toast } from './ui/util';

export async function runSync(): Promise<void> {
  if (state.syncing) return;
  state.syncing = true;
  state.syncError = '';
  rerender();
  const res = await syncNow();
  if (!res.ok) state.syncError = navigator.onLine ? res.error : 'hors ligne : copie locale conservée';
  await loadState();
  state.syncing = false;
  if (location.hash !== '#/play') rerender();
}

export async function copyClaudeRequest(): Promise<void> {
  const text = buildClaudeRequest(state.cards, state.exercises, state.prefs.newPerDay);
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
  toast('Demande copiée : colle-la dans ton projet Claude');
}

export function hasProgress(): boolean {
  return state.reviews.length > 0;
}

export function backupReminderDue(): boolean {
  return state.prefs.backupReminder && backupDue(state.prefs.lastBackup, hasProgress());
}

export async function exportProgress(): Promise<void> {
  const backup = makeBackup({
    cards: state.cards,
    exercises: state.exercises,
    reviews: state.reviews,
    favorites: state.favorites,
    prefs: state.prefs,
  });
  const name = `vocab-anglais-${dayOf(new Date())}.json`;
  const file = new File([JSON.stringify(backup)], name, { type: 'application/json' });
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: name }); // Android : « Enregistrer dans Drive »
    } else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(file);
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    }
  } catch (e) {
    if ((e as Error).name === 'AbortError') return; // partage annulé : pas de sauvegarde comptée
    toast('Export impossible : ' + (e as Error).message);
    return;
  }
  await savePrefs({ lastBackup: Date.now() });
  toast('Progression exportée');
  rerender();
}

export async function restoreProgress(file: File): Promise<void> {
  try {
    const b = parseBackup(await file.text());
    const when = new Date(b.exportedAt).toLocaleDateString('fr-FR');
    if (!confirm(`Remplacer ta progression actuelle par la sauvegarde du ${when} (${b.reviews.length} réponses) ?`)) return;
    await replaceAll({ cards: b.cards, exercises: b.exercises, reviews: b.reviews, favorites: b.favorites });
    await savePrefs({ ...(b.prefs as object), lastBackup: Date.now() });
    await loadState();
    toast('Progression restaurée');
    rerender();
    void runSync();
  } catch (e) {
    alert('Restauration impossible : ' + (e as Error).message);
  }
}
