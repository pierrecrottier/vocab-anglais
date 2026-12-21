import { copyBackup, exportProgress, exportState, restoreProgress, runSync } from '../actions';
import { rerender } from '../router';
import { SHEET_ID } from '../sheet';
import { savePrefs, state } from '../state';
import { timeAgo } from '../time';
import { esc, onAct } from './util';

export function renderSettings(root: HTMLElement): void {
  const p = state.prefs;
  const r = state.lastSync?.report;
  root.innerHTML = `
  <div class="page">
    <h1 class="title"><a href="#/" class="back" aria-label="Retour">‹</a> Réglages</h1>

    <section class="card-box">
      <h2>Source</h2>
      <p>Google Sheet · onglet « Vocabulaire »<br>
        <a class="link" href="https://docs.google.com/spreadsheets/d/${SHEET_ID}/edit" target="_blank" rel="noopener">Ouvrir le Sheet</a></p>
      <p class="muted">${state.lastSync ? `Dernière synchro : ${timeAgo(state.lastSync.at)} (${new Date(state.lastSync.at).toLocaleString('fr-FR')})` : 'Jamais synchronisé'}</p>
      ${r ? `<ul class="report">
        <li><b>${r.added}</b> nouveau${r.added > 1 ? 'x' : ''}</li><li><b>${r.modified}</b> modifié${r.modified > 1 ? 's' : ''}</li>
        <li><b>${r.deactivated}</b> désactivé${r.deactivated > 1 ? 's' : ''}</li><li class="${r.errors.length ? 'bad' : ''}"><b>${r.errors.length}</b> en erreur</li></ul>
        ${r.errors.map((e) => `<p class="error small">Ligne ${e.row}${e.id ? ` (${esc(e.id)})` : ''} : ${esc(e.reason)}</p>`).join('')}` : ''}
      ${state.syncError ? `<p class="error small">✗ ${esc(state.syncError)}</p>` : ''}
      <button class="btn" data-act="sync" ${state.syncing ? 'disabled' : ''}>${state.syncing ? 'Synchronisation…' : 'Mettre à jour maintenant'}</button>
    </section>

    <section class="card-box">
      <h2>Objectifs</h2>
      <div class="stepper"><span>Nouveaux mots par jour</span>
        <button class="sq" data-act="npd" data-d="-1" aria-label="Moins">−</button><b>${p.newPerDay}</b><button class="sq" data-act="npd" data-d="1" aria-label="Plus">+</button></div>
      <div class="stepper"><span>Objectif du jour (minutes)</span>
        <button class="sq" data-act="goal" data-d="-5" aria-label="Moins">−</button><b>${p.goalMinutes}</b><button class="sq" data-act="goal" data-d="5" aria-label="Plus">+</button></div>
    </section>

    <section class="card-box">
      <h2>Sauvegarde de ma progression</h2>
      <p class="muted">${p.lastBackup ? `Dernier export : ${timeAgo(p.lastBackup)}` : 'Jamais exportée'}. Range le fichier dans ton Drive.</p>
      <button class="btn" data-act="export">Exporter ma progression</button>
      ${exportState.msg ? `<p class="${exportState.ok ? 'okmsg' : 'error'} small">${esc(exportState.msg)}</p>` : ''}
      <button class="btn" data-act="copybackup">Copier la sauvegarde (si l'export ne marche pas)</button>
      <label class="btn file">Restaurer<input type="file" id="restore" accept="application/json,.json" hidden></label>
      <label class="check"><input type="checkbox" id="remind" ${p.backupReminder ? 'checked' : ''}> Me rappeler chaque semaine</label>
    </section>
    <p class="muted small center">Version du ${new Date(__BUILD__).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}</p>
  </div>`;

  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  onAct(root, {
    sync: () => void runSync(),
    export: () => void exportProgress(),
    copybackup: () => void copyBackup(),
    npd: async (el) => { await savePrefs({ newPerDay: clamp(p.newPerDay + Number(el.dataset.d), 1, 50) }); rerender(); },
    goal: async (el) => { await savePrefs({ goalMinutes: clamp(p.goalMinutes + Number(el.dataset.d), 5, 180) }); rerender(); },
  });
  root.querySelector<HTMLInputElement>('#restore')!.addEventListener('change', (e) => {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (f) void restoreProgress(f);
  });
  root.querySelector<HTMLInputElement>('#remind')!.addEventListener('change', (e) => {
    void savePrefs({ backupReminder: (e.target as HTMLInputElement).checked });
  });
}
