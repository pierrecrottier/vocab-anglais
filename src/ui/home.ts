import { backupReminderDue, copyClaudeRequest, exportProgress, runSync } from '../actions';
import { STOCK_ALERT_DAYS } from '../claudeRequest';
import { addDays, dayOf } from '../leitner';
import { stockDays, unseenWords } from '../queue';
import { go } from '../router';
import { buildQueue, homeConfig } from '../session';
import { activeCards, state } from '../state';
import { minutesOn, streak, successRate, weekDays, wordRows } from '../stats';
import { paceFor, startSession } from './play';
import { startWriting, weekWordCount } from './write';
import { esc, fmtNum, frDate, ICON, navHtml, onAct } from './util';
import { timeAgo } from '../time';

const DAY_LETTERS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

function ring(done: number, goal: number): string {
  const r = 54, c = 2 * Math.PI * r;
  const frac = Math.min(1, goal > 0 ? done / goal : 0);
  return `<svg viewBox="0 0 140 140" class="ring" role="img" aria-label="Objectif du jour">
    <circle cx="70" cy="70" r="${r}" fill="none" stroke="#e5eaf5" stroke-width="12"/>
    ${frac > 0 ? `<circle cx="70" cy="70" r="${r}" fill="none" stroke="${frac >= 1 ? 'var(--ok)' : 'var(--accent)'}" stroke-width="12" stroke-linecap="round"
      stroke-dasharray="${c * frac} ${c}" transform="rotate(-90 70 70)"/>` : ''}
    <text x="70" y="68" text-anchor="middle" class="ring-big">${fmtNum(Math.min(done, 999), done < 10 ? 1 : 0)}</text>
    <text x="70" y="90" text-anchor="middle" class="ring-small">sur ${goal} min</text>
  </svg>`;
}

export function renderHome(root: HTMLElement): void {
  const now = new Date();
  const today = dayOf(now);
  const { prefs, reviews } = state;
  const minToday = minutesOn(reviews, today);
  const remaining = Math.max(0, Math.ceil(prefs.goalMinutes - minToday));
  const cards = activeCards();
  const days = streak(reviews, today);
  const week = weekDays(today);
  const doneDays = new Set(reviews.map((r) => dayOf(new Date(r.at))));
  const rows = wordRows(cards, state.exercises);
  const rate = successRate(reviews, addDays(today, -6));
  const countedToday = reviews.filter((r) => r.counted && dayOf(new Date(r.at)) === today).length;
  const stock = stockDays(state.exercises, cards, prefs.newPerDay);
  const unseen = unseenWords(state.exercises, cards);
  const sessionMin = Math.min(60, Math.max(5, Math.ceil(remaining / 5) * 5));
  const homeCfg = homeConfig(sessionMin);
  const available = buildQueue(homeCfg, state.cards, state.exercises, today, prefs.newPerDay, Math.random, paceFor(homeCfg)).length;
  const empty = cards.length === 0;

  const stockPct = Math.min(100, (stock / 14) * 100);
  root.innerHTML = `
  <header class="hero">
    <div class="hero-top">
      <div><h1>Bonjour Pierre</h1><p>${esc(frDate(now))}</p></div>
      <div class="hero-right">
        <span class="streak" title="Jours d'affilée">${ICON.flame}<b>${days}</b> jour${days > 1 ? 's' : ''}</span>
        <a href="#/settings" class="icon-btn" aria-label="Réglages">${ICON.gear}</a>
      </div>
    </div>
  </header>
  <div class="page pull">
    ${backupReminderDue() ? `<div class="banner"><span>Pense à sauvegarder ta progression (une fois par semaine).</span><button class="btn small" data-act="export">Exporter</button></div>` : ''}
    <section class="card-box center">
      ${ring(minToday, prefs.goalMinutes)}
      ${empty
        ? `<p class="muted">Aucun mot pour l'instant. ${navigator.onLine ? 'Mets à jour pour lire le Sheet.' : 'Connecte-toi une première fois pour lire le Sheet.'}</p>`
        : available === 0
          ? `<button class="btn primary big" disabled>Rien à réviser maintenant</button>`
          : `<button class="btn primary big" data-act="continue">${remaining > 0 ? `Continuer · ${remaining} min restantes` : 'Objectif atteint · réviser encore'}</button>`}
    </section>

    ${weekWordCount() > 0 ? `<button class="btn" data-act="write">✎ Réécrire les mots de la semaine · ${weekWordCount()}</button>` : ''}

    <section class="card-box">
      <h2>Cette semaine</h2>
      <div class="week">${week.map((d, i) => `
        <div class="day ${doneDays.has(d) ? 'done' : ''} ${d === today ? 'today' : ''}">
          <span class="dot">${doneDays.has(d) ? '✓' : ''}</span><small>${DAY_LETTERS[i]}</small>
        </div>`).join('')}</div>
    </section>

    ${state.favorites.length ? `<section class="card-box"><h2>Sessions favorites</h2><div class="chips">${state.favorites.map((f, i) => `
      <span class="fav"><button class="chip" data-act="fav" data-i="${i}">${esc(f.name)} · ${f.config.durationMin} min</button><button class="x" data-act="delfav" data-i="${i}" aria-label="Supprimer ${esc(f.name)}">×</button></span>`).join('')}</div></section>` : ''}

    <section class="tiles">
      <div class="tile"><b>${rows.filter((r) => r.status === 'acquis').length}</b><span>mots acquis</span></div>
      <div class="tile"><b>${rows.filter((r) => r.status === 'en_cours').length}</b><span>en cours</span></div>
      <div class="tile"><b>${rate === null ? '—' : Math.round(rate * 100) + ' %'}</b><span>réussite sur 7 jours</span></div>
      <div class="tile"><b>${countedToday}</b><span>cartes aujourd'hui</span></div>
    </section>

    <section class="card-box">
      <h2>Nouveaux mots en stock : ${stock === Infinity ? '—' : `${fmtNum(stock)} jour${stock >= 2 ? 's' : ''}`}</h2>
      <div class="gauge ${stock < STOCK_ALERT_DAYS ? 'low' : ''}"><i style="width:${stockPct}%"></i></div>
      <p class="muted small">${unseen} mot${unseen > 1 ? 's' : ''} jamais vu${unseen > 1 ? 's' : ''} · ${prefs.newPerDay} nouveaux par jour</p>
      ${stock < STOCK_ALERT_DAYS ? `<button class="btn" data-act="claude">Préparer ma demande à Claude</button>` : ''}
    </section>

    <p class="syncline">${state.syncing ? 'Synchronisation…' : state.lastSync ? `Synchronisé ${timeAgo(state.lastSync.at)}` : 'Jamais synchronisé'}
      · <button class="link" data-act="sync" ${state.syncing ? 'disabled' : ''}>Mettre à jour</button></p>
    ${state.syncError ? `<p class="error small">✗ ${esc(state.syncError)}</p>` : ''}
  </div>
  ${navHtml('home')}`;

  onAct(root, {
    continue: () => startSession(homeCfg),
    write: () => startWriting(),
    fav: (el) => startSession(state.favorites[Number(el.dataset.i)].config),
    delfav: async (el) => {
      const f = state.favorites[Number(el.dataset.i)];
      if (!confirm(`Supprimer le favori « ${f.name} » ?`)) return;
      const { deleteKey } = await import('../db');
      await deleteKey('favorites', f.name);
      state.favorites = state.favorites.filter((x) => x.name !== f.name);
      go('');
    },
    claude: () => void copyClaudeRequest(),
    sync: () => void runSync(),
    export: () => void exportProgress(),
  });
}
