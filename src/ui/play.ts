import { commitAnswer, revertAnswer } from '../db';
import { dayOf } from '../leitner';
import { go } from '../router';
import { runtime } from '../runtime';
import { buildQueue, Session } from '../session';
import { avgCardMs } from '../stats';
import { applyExercise, cardOf, savePrefs, state } from '../state';
import type { Card, Exercise, Mode, SessionConfig } from '../types';
import { splitList } from '../cardTypes';
import { esc, ICON, mmss, onAct, toast } from './util';

export function paceFor(config: SessionConfig): { fillMs: number; avgMs: number } {
  return { fillMs: config.durationMin * 60_000, avgMs: avgCardMs(state.reviews) };
}

export async function startSession(config: SessionConfig): Promise<void> {
  const queue = buildQueue(config, state.cards, state.exercises, dayOf(new Date()), state.prefs.newPerDay, Math.random, paceFor(config));
  if (queue.length === 0) { toast('Rien à réviser avec ces choix'); return; }
  runtime.current = {
    session: new Session(queue, state.exercises, config.durationMin * 60_000),
    config,
    elapsedMs: 0,
  };
  await savePrefs({ lastConfig: config });
  go('play');
}

/** Prononciation anglaise britannique si le téléphone a la voix. */
export function speak(text: string): void {
  if (!('speechSynthesis' in window)) { toast('Audio indisponible sur cet appareil'); return; }
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'en-GB';
  const voices = speechSynthesis.getVoices();
  const v = voices.find((x) => x.lang.replace('_', '-') === 'en-GB') ?? voices.find((x) => x.lang.startsWith('en'));
  if (v) u.voice = v;
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
}

const LABEL: Record<Mode, string> = { fr_en: 'Français → Anglais', en_fr: 'Anglais → Français', synonyme: 'Un synonyme en anglais' };

function front(c: Card, mode: Mode): string {
  return mode === 'fr_en' ? c.content.fr : c.content.en;
}

function back(c: Card, mode: Mode): string {
  const k = c.content;
  const answer = mode === 'fr_en' ? k.en : mode === 'en_fr' ? k.fr : splitList(k.synonymes).join(' · ');
  const extra: string[] = [];
  if (mode === 'synonyme') extra.push(`<p class="sub">${esc(k.en)} · ${esc(k.fr)}</p>`);
  if (mode === 'fr_en' && splitList(k.synonymes).length) extra.push(`<p class="sub">Synonymes : ${esc(splitList(k.synonymes).join(', '))}</p>`);
  if (k.prononciation) extra.push(`<p class="pron">${esc(k.prononciation)}</p>`);
  if (k.exemple_en) extra.push(`<p class="ex">${esc(k.exemple_en)}<br><span>${esc(k.exemple_fr)}</span></p>`);
  if (k.piege) extra.push(`<p class="note">⚠ ${esc(k.piege)}</p>`);
  if (k.note) extra.push(`<p class="note">${esc(k.note)}</p>`);
  return `<div class="word">${esc(answer)}</div>${extra.join('')}`;
}

export function renderPlay(root: HTMLElement): (() => void) | void {
  const current = runtime.current;
  if (!current) { go(''); return; }
  const rt = current;
  const { session } = rt;
  let flipped = false;
  let cardMs = 0;
  let busy = false;
  let last = performance.now();

  const timer = setInterval(() => {
    const now = performance.now();
    if (!document.hidden) { rt.elapsedMs += now - last; cardMs += now - last; }
    last = now;
    const left = session.durationMs - rt.elapsedMs;
    const el = root.querySelector('#time');
    if (el) { el.textContent = mmss(left); el.classList.toggle('over', left <= 0); }
  }, 250);

  function finish(): void {
    clearInterval(timer);
    go(session.log.length ? 'end' : '');
  }

  function draw(): void {
    const ex = session.current();
    if (!ex) { finish(); return; }
    const c = cardOf(ex.cardId)!;
    const left = session.durationMs - rt.elapsedMs;
    root.innerHTML = `
    <div class="play">
      <header class="play-top">
        <button class="icon-btn" data-act="quit" aria-label="Terminer la session">${ICON.close}</button>
        <div class="timebox"><span id="time" class="time ${left <= 0 ? 'over' : ''}">${mmss(left)}</span><small>${session.queue.length} à voir</small></div>
        <button class="icon-btn" data-act="undo" aria-label="Annuler la dernière note" ${session.canUndo() ? '' : 'disabled'}>${ICON.undo}</button>
      </header>
      <main class="flash ${flipped ? 'flipped' : ''}" data-act="flip" tabindex="0">
        <p class="label">${LABEL[ex.mode]}</p>
        <div class="word front">${esc(front(c, ex.mode))}</div>
        ${flipped
          ? `<hr>${back(c, ex.mode)}<button class="audio" data-act="audio" aria-label="Écouter">${ICON.speaker}</button>
             <button class="known" data-act="acquire">★ Je le connais : mettre en acquis</button>`
          : `<p class="hint">Répondez de tête, puis touchez pour vérifier</p>`}
      </main>
      <footer class="answers ${flipped ? '' : 'hidden'}">
        <button class="ans ko" data-act="ko" aria-label="Pas su">${ICON.cross}</button>
        <button class="ans ok" data-act="ok" aria-label="Su">${ICON.check}</button>
      </footer>
    </div>`;
  }

  async function reply(success: boolean): Promise<void> {
    if (busy || !flipped) return;
    busy = true;
    const { exercise, review } = session.answer(success, new Date(), rt.elapsedMs, cardMs);
    const rid = await commitAnswer([exercise], review);
    session.setRid(rid);
    applyExercise(exercise);
    state.reviews.push({ ...review, rid });
    flipped = false;
    cardMs = 0;
    busy = false;
    if (session.finished(rt.elapsedMs)) finish(); else draw();
  }

  async function acquire(): Promise<void> {
    if (busy || !flipped) return;
    busy = true;
    const { exercises, review } = session.acquire(new Date(), cardMs);
    const rid = await commitAnswer(exercises, review);
    session.setRid(rid);
    exercises.forEach(applyExercise);
    state.reviews.push({ ...review, rid });
    flipped = false;
    cardMs = 0;
    busy = false;
    toast('Mot mis en acquis · « Annuler » pour revenir');
    if (session.finished(rt.elapsedMs)) finish(); else draw();
  }

  async function undo(): Promise<void> {
    if (busy) return;
    const u = session.undo();
    if (!u) return;
    busy = true;
    await revertAnswer(u.exercises, u.rid);
    u.exercises.forEach(applyExercise);
    state.reviews = state.reviews.filter((r) => r.rid !== u.rid);
    flipped = false;
    cardMs = 0;
    busy = false;
    draw();
  }

  function flip(): void {
    if (!flipped) { flipped = true; draw(); }
  }

  const keys = (e: KeyboardEvent): void => {
    if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); flip(); }
    else if (e.key === 'ArrowLeft') void reply(false);
    else if (e.key === 'ArrowRight') void reply(true);
    else if (e.key === 'a') void acquire();
    else if (e.key === 'Backspace' || e.key === 'z') void undo();
  };
  document.addEventListener('keydown', keys);

  onAct(root, {
    flip,
    audio: (_el, ev) => {
      ev.stopPropagation();
      const ex = session.current();
      const c = ex && cardOf(ex.cardId);
      if (!c) return;
      // Carte synonyme : on lit la réponse (les synonymes), pas le mot de départ.
      const syn = splitList(c.content.synonymes);
      speak(ex.mode === 'synonyme' && syn.length ? syn.join(', ') : c.content.en);
    },
    acquire: () => void acquire(),
    ok: () => void reply(true),
    ko: () => void reply(false),
    undo: () => void undo(),
    quit: () => { if (confirm('Terminer la session ?')) finish(); },
  });

  draw();
  return () => { clearInterval(timer); document.removeEventListener('keydown', keys); };
}

export type { Exercise };
