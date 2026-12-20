import { go } from '../router';
import { runtime } from '../runtime';
import { cardOf } from '../state';
import type { LogEntry } from '../session';
import { esc, mmss, onAct } from './util';
import { startSession } from './play';
import { startWriting, weekWordCount } from './write';

const BOX = ['Nouveau', 'boîte 1', 'boîte 2', 'boîte 3', 'boîte 4', 'acquis'];

function word(l: LogEntry): string {
  const c = cardOf(l.cardId);
  if (!c) return l.cardId;
  const tag = l.mode === 'synonyme' ? ' (synonyme)' : '';
  return l.mode === 'en_fr' ? `${c.content.en} → ${c.content.fr}${tag}` : `${c.content.fr} → ${c.content.en}${tag}`;
}

export function renderEnd(root: HTMLElement): void {
  const rt = runtime.current;
  if (!rt) { go(''); return; }
  const s = rt.session.summary();
  const pct = s.firstTryTotal ? Math.round((s.firstTryCorrect / s.firstTryTotal) * 100) : 0;
  const list = (items: LogEntry[], extra: (l: LogEntry) => string) =>
    items.length
      ? `<ul class="list">${items.map((l) => `<li><span>${esc(word(l))}</span><small>${extra(l)}</small></li>`).join('')}</ul>`
      : '';

  root.innerHTML = `
  <div class="page end">
    <header class="end-hero">
      <h1>Bel effort !</h1>
      <p>${s.answers} réponse${s.answers > 1 ? 's' : ''} · ${mmss(rt.elapsedMs)}</p>
      <div class="score"><b>${pct} %</b><span>du premier coup (${s.firstTryCorrect} sur ${s.firstTryTotal})</span></div>
    </header>
    <section class="card-box">
      <h2>Mots qui montent · ${s.rising.length}</h2>
      ${s.rising.length ? list(s.rising, (l) => `${BOX[l.boxBefore]} → ${BOX[l.boxAfter]}`) : '<p class="muted">Pas de montée cette fois.</p>'}
    </section>
    <section class="card-box">
      <h2>Mots à retravailler · ${s.toReview.length}</h2>
      ${s.toReview.length ? list(s.toReview, () => 'revient demain') : '<p class="muted">Aucun, bravo.</p>'}
    </section>
    <div class="actions">
      ${weekWordCount() > 0 ? `<button class="btn primary big" data-act="write">Poursuivre : réécrire les mots de la semaine · ${weekWordCount()}</button>` : ''}
      <button class="btn ${weekWordCount() > 0 ? '' : 'primary big'}" data-act="home">Retour à l'accueil</button>
      <button class="btn" data-act="again">Une autre session</button>
    </div>
  </div>`;
  onAct(root, {
    home: () => go(''),
    write: () => startWriting(),
    again: () => void startSession(rt.config),
  });
}
