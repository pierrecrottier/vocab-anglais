import { getAll } from './db';
import { getLastSync, syncNow } from './sync';
import { timeAgo } from './time';
import type { Card, Exercise, LastSync } from './types';

const app = document.getElementById('app')!;
app.innerHTML = `
  <main style="font-family:system-ui,sans-serif;max-width:390px;margin:0 auto;padding:24px">
    <h1 style="margin:0 0 4px">Vocabulaire anglais</h1>
    <p style="color:#555;margin:0 0 16px">Squelette V1 — étape 2</p>
    <p id="counts"></p>
    <p id="sync" style="color:#555"></p>
    <p id="report"></p>
    <button id="update" style="padding:10px 16px;font-size:16px">Mettre à jour</button>
  </main>`;
const $ = (id: string) => document.getElementById(id)!;
let last: LastSync | undefined;
let error = '';

async function render(): Promise<void> {
  const [cards, exercises] = await Promise.all([getAll<Card>('cards'), getAll<Exercise>('exercises')]);
  const active = cards.filter((c) => c.actif).length;
  $('counts').textContent = `${active} cartes actives · ${exercises.filter((e) => e.actif).length} exercices`;
  $('sync').textContent = last ? `Synchronisé ${timeAgo(last.at)}` : 'Jamais synchronisé';
  const r = last?.report;
  $('report').innerHTML = (r
    ? `${r.added} nouveau(x) · ${r.modified} modifié(s) · ${r.deactivated} désactivé(s) · ${r.errors.length} erreur(s)` +
      r.errors.map((e) => `<br><small>ligne ${e.row} ${e.id}: ${e.reason}</small>`).join('')
    : '') + (error ? `<br><span style="color:#b91c1c">✗ ${error}</span>` : '');
}

async function update(): Promise<void> {
  const btn = $('update') as HTMLButtonElement;
  btn.disabled = true;
  btn.textContent = 'Mise à jour…';
  const res = await syncNow();
  if (res.ok) { error = ''; last = { at: res.at, report: res.report }; }
  else error = navigator.onLine ? res.error : 'hors ligne, copie locale conservée';
  btn.disabled = false;
  btn.textContent = 'Mettre à jour';
  await render();
}

$('update').addEventListener('click', update);
(async () => {
  last = await getLastSync();
  await render();
  if (navigator.onLine) await update();
})();
