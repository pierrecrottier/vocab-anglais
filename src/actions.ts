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

/** Résultat du dernier export, affiché dans les Réglages (reste visible, contrairement à une alerte brève). */
export const exportState = { msg: '', ok: true };

function backupJson(): string {
  return JSON.stringify(
    makeBackup({
      cards: state.cards,
      exercises: state.exercises,
      reviews: state.reviews,
      favorites: state.favorites,
      prefs: state.prefs,
    }),
  );
}

function downloadFile(file: File): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}

function finishExport(ok: boolean, msg: string): void {
  exportState.ok = ok;
  exportState.msg = msg;
  toast(msg, 6000);
  rerender();
}

/**
 * Export : partage Android d'abord (Drive…), puis téléchargement si le partage est refusé
 * (ex. « Permission denied » sur certains types de fichier). Une sauvegarde n'est comptée que si l'un des deux a réussi.
 */
export async function exportProgress(): Promise<void> {
  const json = backupJson();
  const name = `vocab-anglais-${dayOf(new Date())}.json`;
  const kb = Math.max(1, Math.round(json.length / 1024));
  const candidates = [
    new File([json], name, { type: 'application/json' }),
    new File([json], name, { type: 'text/plain' }), // type souvent mieux accepté par le partage Android
  ];
  let shareError = '';
  if (typeof navigator.share === 'function' && typeof navigator.canShare === 'function') {
    for (const f of candidates) {
      if (!navigator.canShare({ files: [f] })) continue;
      try {
        await navigator.share({ files: [f], title: name });
        await savePrefs({ lastBackup: Date.now() });
        return finishExport(true, `Exporté (${kb} Ko) : ${name}. Enregistre-le dans ton Drive.`);
      } catch (e) {
        if ((e as Error).name === 'AbortError') return finishExport(false, 'Export annulé : rien n\'a été sauvegardé.');
        shareError = `${(e as Error).name}: ${(e as Error).message}`;
      }
    }
  }
  try {
    downloadFile(candidates[0]);
    await savePrefs({ lastBackup: Date.now() });
    finishExport(
      true,
      `Fichier téléchargé (${kb} Ko) : ${name}, dans les Téléchargements du téléphone. Range-le dans ton Drive.` +
        (shareError ? ` (Le partage a été refusé : ${shareError})` : ''),
    );
  } catch (e) {
    finishExport(false, `Export impossible : ${(e as Error).message}${shareError ? ` / partage : ${shareError}` : ''}. Utilise « Copier la sauvegarde ».`);
  }
}

/** Dernier recours : copie la sauvegarde dans le presse-papiers (à coller dans une note ou un mail). */
export async function copyBackup(): Promise<void> {
  try {
    await navigator.clipboard.writeText(backupJson());
    await savePrefs({ lastBackup: Date.now() });
    finishExport(true, 'Sauvegarde copiée : colle-la dans une note ou un mail à toi-même.');
  } catch (e) {
    finishExport(false, `Copie impossible : ${(e as Error).message}`);
  }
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
