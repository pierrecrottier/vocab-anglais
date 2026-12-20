import { state } from '../state';
import { spellingFaults, wordRows, type WordRow } from '../stats';
import type { Mode } from '../types';
import { esc, navHtml, onAct } from './util';

type Filter = 'tous' | 'nouveau' | 'en_cours' | 'acquis' | 'difficiles' | 'inactifs';
let filter: Filter = 'tous';
let query = '';

const FILTERS: [Filter, string][] = [
  ['tous', 'Tous'], ['nouveau', 'Nouveaux'], ['en_cours', 'En cours'], ['acquis', 'Acquis'], ['difficiles', 'Difficiles'], ['inactifs', 'Inactifs'],
];
const MODE_TAG: Record<Mode, string> = { fr_en: '→EN', en_fr: '→FR', synonyme: '≈' };

function keep(r: WordRow): boolean {
  if (filter === 'inactifs') return !r.card.actif;
  if (!r.card.actif) return false;
  if (filter === 'difficiles') return r.failures >= 2;
  return filter === 'tous' || r.status === filter;
}

export function renderWords(root: HTMLElement): void {
  const rows = wordRows(state.cards, state.exercises);
  const faults = spellingFaults(state.reviews);
  const q = query.trim().toLowerCase();
  const shown = rows.filter(keep).filter((r) =>
    !q || [r.card.content.fr, r.card.content.en, r.card.theme].some((x) => x?.toLowerCase().includes(q)));
  const count = (f: Filter) => { const old = filter; filter = f; const n = rows.filter(keep).length; filter = old; return n; };

  root.innerHTML = `
  <div class="page">
    <h1 class="title">Mes mots</h1>
    <input class="search" id="q" type="search" placeholder="Rechercher" value="${esc(query)}" aria-label="Rechercher un mot">
    <div class="chips scroll">${FILTERS.map(([f, l]) =>
      `<button class="chip ${f === filter ? 'on' : ''}" data-act="f" data-f="${f}">${l} · ${count(f)}</button>`).join('')}</div>
    <ul class="list words">${shown.map((r) => `
      <li class="${r.card.actif ? '' : 'off'}">
        <div><b>${esc(r.card.content.fr)}</b><span class="muted"> — ${esc(r.card.content.en)}</span>
          <small>${esc(r.card.theme)}</small></div>
        <div class="meta">
          ${r.exercises.map((e) => `<span class="box b${e.box}" title="${MODE_TAG[e.mode]}">${MODE_TAG[e.mode]} ${e.box === 0 ? 'nouveau' : e.box === 5 ? 'acquis' : 'B' + e.box}</span>`).join('')}
          ${faults.get(r.card.id) ? `<span class="err" title="Fautes d'orthographe (réécriture)">✎ ${faults.get(r.card.id)}</span>` : ''}
          <span class="err ${r.failures >= 2 ? 'hot' : ''}">${r.failures} erreur${r.failures > 1 ? 's' : ''}</span>
        </div>
      </li>`).join('') || '<li class="muted">Aucun mot.</li>'}</ul>
  </div>
  ${navHtml('words')}`;

  const input = root.querySelector<HTMLInputElement>('#q')!;
  input.addEventListener('input', () => {
    query = input.value;
    const pos = input.selectionStart;
    renderWords(root);
    const n = root.querySelector<HTMLInputElement>('#q')!;
    n.focus();
    n.setSelectionRange(pos, pos);
  });
  onAct(root, { f: (el) => { filter = el.dataset.f as Filter; renderWords(root); } });
}
