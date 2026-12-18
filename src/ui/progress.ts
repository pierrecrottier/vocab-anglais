import { dayOf } from '../leitner';
import { state } from '../state';
import { boxDistribution, hardest, minutesOn, weekDays, wordRows } from '../stats';
import { esc, fmtNum, navHtml } from './util';

const LETTERS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const BOX_LABEL = ['0 · Nouveau', '1 · demain', '2 · 2 jours', '3 · 4 jours', '4 · 8 jours', '5 · Acquis'];

function chart(values: number[], todayIdx: number, goal: number): string {
  const W = 340, H = 170, top = 14, bottom = 26, left = 6, right = 6;
  const max = Math.max(goal * 1.25, ...values, 5);
  const bw = (W - left - right) / 7;
  const y = (v: number) => top + (H - top - bottom) * (1 - v / max);
  const bars = values.map((v, i) => {
    const h = Math.max(0, (H - top - bottom) * (v / max));
    const x = left + i * bw + bw * 0.18;
    const w = bw * 0.64;
    const fill = i === todayIdx ? 'var(--accent)' : i > todayIdx ? '#e5eaf5' : '#93b4f5';
    return `<rect x="${x}" y="${H - bottom - h}" width="${w}" height="${h}" rx="5" fill="${fill}"/>
      ${v > 0 ? `<text x="${x + w / 2}" y="${H - bottom - h - 4}" class="cv" text-anchor="middle">${fmtNum(v, v < 10 ? 1 : 0)}</text>` : ''}
      <text x="${x + w / 2}" y="${H - 8}" class="cl ${i === todayIdx ? 'now' : ''}" text-anchor="middle">${LETTERS[i]}</text>`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Minutes cette semaine">
    <line x1="0" x2="${W}" y1="${y(goal)}" y2="${y(goal)}" stroke="var(--ok)" stroke-width="1.5" stroke-dasharray="5 4"/>
    <text x="${W - 4}" y="${y(goal) - 4}" text-anchor="end" class="cg">objectif ${goal} min</text>
    ${bars}</svg>`;
}

export function renderProgress(root: HTMLElement): void {
  const today = dayOf(new Date());
  const days = weekDays(today);
  const values = days.map((d) => (d > today ? 0 : minutesOn(state.reviews, d)));
  const todayIdx = days.indexOf(today);
  const total = values.reduce((a, b) => a + b, 0);
  const dist = boxDistribution(state.exercises.filter((e) => state.cards.find((c) => c.id === e.cardId)?.actif));
  const maxD = Math.max(1, ...dist);
  const rows = wordRows(state.cards.filter((c) => c.actif), state.exercises);
  const hard = hardest(rows, 10);

  root.innerHTML = `
  <div class="page">
    <h1 class="title">Progression</h1>
    <section class="card-box">
      <h2>Minutes cette semaine · ${fmtNum(total)} min</h2>
      ${chart(values, todayIdx, state.prefs.goalMinutes)}
    </section>
    <section class="card-box">
      <h2>Répartition par boîte</h2>
      ${dist.map((n, i) => `<div class="bar-row"><span>${BOX_LABEL[i]}</span>
        <div class="bar"><i class="b${i}" style="width:${(n / maxD) * 100}%"></i></div><b>${n}</b></div>`).join('')}
    </section>
    <section class="card-box">
      <h2>Mots les plus difficiles</h2>
      ${hard.length ? `<ul class="list">${hard.map((r) => `<li><span><b>${esc(r.card.content.fr)}</b> — ${esc(r.card.content.en)}</span><small>${r.failures} erreur${r.failures > 1 ? 's' : ''}</small></li>`).join('')}</ul>`
        : '<p class="muted">Aucune erreur pour l’instant.</p>'}
    </section>
  </div>
  ${navHtml('progress')}`;
}
