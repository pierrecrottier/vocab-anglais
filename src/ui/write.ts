import { commitAnswer, putReview } from '../db';
import { dayOf } from '../leitner';
import { go } from '../router';
import { acceptedAnswers, check, type Verdict } from '../saisie';
import { splitList } from '../cardTypes';
import { state } from '../state';
import { weekWords } from '../stats';
import type { Card, Review } from '../types';
import { speak } from './play';
import { esc, ICON, onAct, toast } from './util';

interface Attempt {
  card: Card;
  typed: string;
  verdict: Verdict;
  rid: number;
}

interface Run {
  queue: Card[];
  index: number;
  attempts: Attempt[];
  startedAt: number;
}

let run: Run | null = null;

export function weekWordCount(): number {
  return weekWords(state.cards, state.exercises, dayOf(new Date())).length;
}

function shuffle<T>(a: T[]): T[] {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

/** Réécriture des mots de la semaine : aucun effet sur les boîtes du Leitner (les exercices ne sont jamais touchés). */
export function startWriting(): void {
  const words = weekWords(state.cards, state.exercises, dayOf(new Date()));
  if (!words.length) { toast('Aucun mot vu pour la première fois cette semaine'); return; }
  run = { queue: shuffle(words), index: 0, attempts: [], startedAt: Date.now() };
  go('write');
}

/** Comme le verso d'une carte : réponse, prononciation + audio, synonymes, phrase de contexte, piège, note. */
function details(card: Card): string {
  const k = card.content;
  const syn = splitList(k.synonymes);
  return `<section class="details">
    <div class="ans-line"><span class="word en">${esc(k.en)}</span>
      <button class="audio inline" data-act="audio" aria-label="Écouter">${ICON.speaker}</button></div>
    ${k.prononciation ? `<p class="pron">${esc(k.prononciation)}</p>` : ''}
    ${syn.length ? `<p class="sub">Synonymes : ${esc(syn.join(', '))}</p>` : ''}
    ${k.exemple_en ? `<p class="ex">${esc(k.exemple_en)}${k.exemple_fr ? `<br><span>${esc(k.exemple_fr)}</span>` : ''}</p>` : ''}
    ${k.piege ? `<p class="note">⚠ ${esc(k.piege)}</p>` : ''}
    ${k.note ? `<p class="note">${esc(k.note)}</p>` : ''}
  </section>`;
}

/** Réponse + bouton audio sur une seule ligne : la taille du texte (puis du bouton) s'adapte à la largeur disponible. */
export function fitAnswer(root: HTMLElement): void {
  const line = root.querySelector<HTMLElement>('.ans-line');
  const word = line?.querySelector<HTMLElement>('.word.en');
  const btn = line?.querySelector<HTMLElement>('.audio');
  const box = line?.parentElement;
  if (!line || !word || !btn || !box) return;
  const MAX = 27, MIN = 10;
  const gap = parseFloat(getComputedStyle(line).columnGap) || 10;
  let fs = MAX;
  btn.style.width = btn.style.height = '';
  word.style.fontSize = `${fs}px`;
  const fits = () => word.offsetWidth + gap + btn.offsetWidth <= box.clientWidth;
  while (fs > MIN && !fits()) { fs -= 0.5; word.style.fontSize = `${fs}px`; }
  if (!fits()) { btn.style.width = btn.style.height = '32px'; while (fs > MIN && !fits()) { fs -= 0.5; word.style.fontSize = `${fs}px`; } }
}

const VERDICT_TEXT: Record<Verdict, string> = { juste: 'Correct', presque: 'Presque', faux: 'Faux' };

export function renderWrite(root: HTMLElement): (() => void) | void {
  const current = run;
  if (!current) { go(''); return; }
  const r = current;
  let checked: Attempt | null = null;
  let shownAt = performance.now();

  function bilan(): void {
    const ok = r.attempts.filter((a) => a.verdict === 'juste').length;
    const bad = r.attempts.filter((a) => a.verdict !== 'juste');
    root.innerHTML = `
    <div class="page end">
      <header class="end-hero">
        <h1>Bien écrit !</h1>
        <p>${r.attempts.length} mot${r.attempts.length > 1 ? 's' : ''} · ${Math.max(1, Math.round((Date.now() - r.startedAt) / 60000))} min</p>
        <div class="score"><b>${ok} / ${r.attempts.length}</b><span>bien orthographiés</span></div>
      </header>
      <section class="card-box">
        <h2>À retravailler · ${bad.length}</h2>
        ${bad.length ? `<ul class="list">${bad.map((a) => `<li><span><b>${esc(a.card.content.fr)}</b><br>
            <span class="muted">${esc(a.typed || '—')}</span> → <b>${esc(a.card.content.en)}</b></span>
            <small>${a.verdict === 'presque' ? 'presque' : 'faux'}</small></li>`).join('')}</ul>`
          : '<p class="muted">Aucune faute, bravo.</p>'}
      </section>
      <p class="muted small center">Cette réécriture ne modifie pas tes boîtes Leitner.</p>
      <div class="actions"><button class="btn primary big" data-act="home">Retour à l'accueil</button></div>
    </div>`;
  }

  function draw(): void {
    if (r.index >= r.queue.length) { bilan(); return; }
    const card = r.queue[r.index];
    const k = card.content;
    const res = checked;
    const verdictBlock = res
      ? `<div class="verdict ${res.verdict}">
           <b>${VERDICT_TEXT[res.verdict]}</b>
           ${res.verdict === 'juste' ? '' : `<p>Tu as écrit : <i>${esc(res.typed || '—')}</i></p>`}
         </div>${details(card)}`
      : '';
    root.innerHTML = `
    <div class="play write">
      <header class="play-top">
        <button class="icon-btn" data-act="quit" aria-label="Terminer">${ICON.close}</button>
        <div class="timebox"><span class="time">${r.index + 1} / ${r.queue.length}</span><small>Réécriture · mots de la semaine</small></div>
        <span></span>
      </header>
      <main class="wcard">
        <p class="label">Écris en anglais</p>
        <div class="word">${esc(k.fr)}</div>
        ${k.type ? `<p class="sub">${esc(k.type)}</p>` : ''}
        ${res ? verdictBlock : `
          <form id="f" autocomplete="off">
            <input id="ans" type="text" inputmode="text" enterkeyhint="done" autocapitalize="off" autocorrect="off" spellcheck="false"
              placeholder="Ta réponse" aria-label="Ta réponse en anglais">
          </form>`}
      </main>
      <footer class="wfoot">
        ${res
          ? `${res.verdict !== 'juste' ? '<button class="btn" data-act="mine">J\'avais juste</button>' : ''}
             <button class="btn primary big" data-act="next">${r.index + 1 >= r.queue.length ? 'Terminer' : 'Suivant'}</button>`
          : `<button class="btn" data-act="dunno">Je ne sais pas</button>
             <button class="btn primary big" data-act="verify">Vérifier</button>`}
      </footer>
    </div>`;
    fitAnswer(root);
    root.querySelector<HTMLInputElement>('#ans')?.focus();
    root.querySelector<HTMLFormElement>('#f')?.addEventListener('submit', (e) => { e.preventDefault(); void verify(); });
  }

  async function verify(forced?: string): Promise<void> {
    if (checked) return;
    const card = r.queue[r.index];
    const typed = forced ?? root.querySelector<HTMLInputElement>('#ans')?.value ?? '';
    const verdict = check(typed, acceptedAnswers(card.content));
    const review: Review = {
      exerciseId: `${card.id}:saisie`, at: new Date().toISOString(), success: verdict === 'juste', mode: 'fr_en',
      durationMs: performance.now() - shownAt, counted: false, kind: 'saisie', cardId: card.id, typed, verdict,
    };
    // Aucun exercice écrit : le Leitner n'est pas touché.
    const rid = await commitAnswer([], review);
    state.reviews.push({ ...review, rid });
    checked = { card, typed, verdict, rid };
    r.attempts.push(checked);
    draw();
  }

  async function mine(): Promise<void> {
    const att = checked;
    if (!att || att.verdict === 'juste') return;
    att.verdict = 'juste'; // tout de suite : la suite (Entrée, Suivant) voit déjà la correction
    const rev = state.reviews.find((x) => x.rid === att.rid);
    if (rev) {
      rev.verdict = 'juste';
      rev.success = true;
      await putReview(rev);
    }
    if (checked === att) draw();
  }

  function next(): void {
    checked = null;
    r.index++;
    shownAt = performance.now();
    draw();
  }

  const keys = (e: KeyboardEvent): void => {
    if (e.key === 'Enter' && checked && r.index < r.queue.length) { e.preventDefault(); next(); }
  };
  document.addEventListener('keydown', keys);
  const refit = (): void => fitAnswer(root);
  window.addEventListener('resize', refit);

  onAct(root, {
    audio: () => { const c = r.queue[r.index]; if (c) speak(c.content.en); },
    verify: () => void verify(),
    dunno: () => void verify(''),
    next,
    mine: () => void mine(),
    home: () => go(''),
    quit: () => {
      if (r.attempts.length === 0) { go(''); return; }
      if (confirm('Terminer la réécriture ?')) { r.index = r.queue.length; draw(); }
    },
  });

  draw();
  return () => { document.removeEventListener('keydown', keys); window.removeEventListener('resize', refit); };
}
