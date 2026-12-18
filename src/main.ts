import { fetchTab } from './sheet';

const app = document.getElementById('app')!;
app.innerHTML = `
  <main style="font-family:system-ui,sans-serif;max-width:390px;margin:0 auto;padding:24px">
    <h1 style="margin:0 0 4px">Vocabulaire anglais</h1>
    <p style="color:#555;margin:0 0 16px">Squelette V1 — étape 1</p>
    <p id="status">Lecture du Sheet…</p>
  </main>`;

const status = document.getElementById('status')!;
fetchTab('Vocabulaire')
  .then((rows) => { status.textContent = `✓ Sheet lu : ${rows.length} mots (colonnes : ${Object.keys(rows[0] ?? {}).length})`; })
  .catch((e) => { status.textContent = `✗ Sheet illisible (${e.message}) — hors ligne ?`; });
