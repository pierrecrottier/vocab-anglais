import { putMany } from '../db';
import { dayOf } from '../leitner';
import { go } from '../router';
import { buildQueue, DEFAULT_CONFIG } from '../session';
import { activeCards, savePrefs, state } from '../state';
import type { SessionConfig, StatutFilter } from '../types';
import { pickNew } from '../queue';
import { avgCardMs } from '../stats';
import { paceFor, startSession } from './play';
import { esc, navHtml, onAct } from './util';

let cfg: SessionConfig | null = null;

const MODES: ['flip' | 'synonyme', string][] = [['flip', 'Carte à retourner'], ['synonyme', 'Synonyme']];
const SENS: ['fr_en' | 'en_fr', string][] = [['fr_en', 'FR → EN'], ['en_fr', 'EN → FR']];
const STATUTS: [StatutFilter, string][] = [
  ['a_reviser', "À réviser aujourd'hui"], ['nouveaux', 'Nouveaux'], ['en_cours', 'En cours (vus, pas acquis)'], ['difficiles', 'Difficiles'], ['acquis', 'Acquis'],
];

type ListKey = 'modes' | 'sens' | 'themes' | 'statuts' | 'lots';

export function renderSetup(root: HTMLElement): void {
  cfg ??= { ...DEFAULT_CONFIG, ...(state.prefs.lastConfig ?? {}) };
  const c = cfg;
  const cards = activeCards();
  const themes = [...new Set(cards.map((x) => x.theme))].sort((a, b) => a.localeCompare(b, 'fr'));
  const lots = [...new Set(cards.map((x) => x.lot).filter(Boolean))].sort().reverse();
  const count = buildQueue({ ...c, ordre: 'sheet' }, state.cards, state.exercises, dayOf(new Date()), state.prefs.newPerDay, Math.random, paceFor(c)).length;
  // Pourquoi aucune carte ? Le plus fréquent : la limite de nouveaux mots du jour est atteinte.
  let emptyWhy = '';
  if (count === 0) {
    const today = dayOf(new Date());
    const np = pickNew(state.exercises, cards, today, state.prefs.newPerDay);
    const wantsNew = c.statuts.length === 0 || c.statuts.includes('nouveaux') || c.statuts.includes('a_reviser');
    if (wantsNew && !c.fill && np.remaining === 0) {
      emptyWhy = `Tu as déjà vu ${np.introducedToday} nouveaux mots aujourd'hui (limite : ${state.prefs.newPerDay}). Coche « Compléter avec de nouveaux mots », ou augmente la limite dans les Réglages.`;
    } else if (c.statuts.length > 0 && !wantsNew) {
      emptyWhy = 'Rien de ce statut n\'est à réviser aujourd\'hui. Les cartes difficiles ou acquises apparaissent ici seulement si elles existent.';
    } else {
      emptyWhy = 'Aucune carte ne correspond à ces filtres (thème, lot, mode ou sens). Décoche un choix.';
    }
  }
  const estMin = Math.max(1, Math.round((count * avgCardMs(state.reviews)) / 60_000));

  const chips = (key: ListKey, items: [string, string][]) =>
    `<div class="chips">${items.map(([v, label]) =>
      `<button class="chip ${(c[key] as string[]).includes(v) ? 'on' : ''}" data-act="toggle" data-key="${key}" data-val="${esc(v)}">${esc(label)}</button>`).join('')}</div>`;

  root.innerHTML = `
  <div class="page">
    <h1 class="title">Nouvelle session</h1>
    <section class="card-box">
      <h2>Durée : <span id="dur">${c.durationMin}</span> min</h2>
      <input type="range" id="range" min="5" max="60" step="5" value="${c.durationMin}" aria-label="Durée en minutes">
    </section>
    <section class="card-box"><h2>Modes</h2>${chips('modes', MODES)}<h2 class="mt">Sens</h2>${chips('sens', SENS)}</section>
    <section class="card-box"><h2>Statuts</h2>${chips('statuts', STATUTS)}</section>
    ${themes.length ? `<section class="card-box"><h2>Thèmes</h2>${chips('themes', themes.map((t) => [t, t]))}</section>` : ''}
    ${lots.length ? `<section class="card-box"><h2>Lots</h2>${chips('lots', lots.map((t) => [t, t]))}</section>` : ''}
    <section class="card-box"><h2>Ordre</h2>
      <div class="chips">
        <button class="chip ${c.ordre === 'aleatoire' ? 'on' : ''}" data-act="ordre" data-val="aleatoire">Aléatoire</button>
        <button class="chip ${c.ordre === 'sheet' ? 'on' : ''}" data-act="ordre" data-val="sheet">Ordre du Sheet</button>
      </div>
      <p class="muted small">Aucun choix coché dans un groupe = tous.</p>
    </section>
    <section class="card-box">
      <label class="check"><input type="checkbox" id="fill" ${c.fill ? 'checked' : ''}> Compléter avec de nouveaux mots pour remplir le temps</label>
      <p class="muted small">Sinon, les nouveaux mots s'arrêtent à ${state.prefs.newPerDay} par jour et la session peut finir avant la durée choisie.</p>
    </section>
    <button class="btn" data-act="fav">☆ Enregistrer en favori</button>
    <div class="sticky-start">
      <button class="btn primary big" data-act="start" ${count === 0 ? 'disabled' : ''}>${count === 0 ? 'Aucune carte avec ces choix' : `Commencer · ${c.durationMin} min`}</button>
      ${count === 0 ? `<p class="why">${emptyWhy}</p>${!c.fill ? '<button class="btn" data-act="fillon">Compléter avec de nouveaux mots</button>' : ''}` : ''}
      ${count > 0 ? `<p class="muted small center">${count} exercice${count > 1 ? 's' : ''} · environ ${estMin} min${estMin < c.durationMin ? ` (moins que les ${c.durationMin} min choisies)` : ''}</p>` : ''}
    </div>
  </div>
  ${navHtml('session')}`;

  const range = root.querySelector<HTMLInputElement>('#range')!;
  range.addEventListener('input', () => {
    c.durationMin = Number(range.value);
    root.querySelector('#dur')!.textContent = String(c.durationMin);
    const btn = root.querySelector<HTMLButtonElement>('[data-act=start]')!;
    if (!btn.disabled) btn.textContent = `Commencer · ${c.durationMin} min`;
  });

  root.querySelector<HTMLInputElement>('#fill')!.addEventListener('change', (e) => { c.fill = (e.target as HTMLInputElement).checked; renderSetup(root); });

  onAct(root, {
    toggle: (el) => {
      const list = c[el.dataset.key as ListKey] as string[];
      const v = el.dataset.val!;
      const i = list.indexOf(v);
      if (i >= 0) list.splice(i, 1); else list.push(v);
      renderSetup(root);
    },
    fillon: () => { c.fill = true; renderSetup(root); },
    ordre: (el) => { c.ordre = el.dataset.val as SessionConfig['ordre']; renderSetup(root); },
    start: () => startSession({ ...c }),
    fav: async () => {
      const name = prompt('Nom de la session favorite ?')?.trim();
      if (!name) return;
      const fav = { name, config: JSON.parse(JSON.stringify(c)) as SessionConfig };
      await putMany([{ store: 'favorites', items: [fav] }]);
      state.favorites = [...state.favorites.filter((f) => f.name !== name), fav];
      await savePrefs({ lastConfig: c });
      go('');
    },
  });
}
