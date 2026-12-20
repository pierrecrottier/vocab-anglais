import './style.css';
import { runSync } from './actions';
import { setRenderer } from './router';
import { loadState } from './state';
import { renderEnd } from './ui/end';
import { renderHome } from './ui/home';
import { renderPlay } from './ui/play';
import { renderProgress } from './ui/progress';
import { renderSettings } from './ui/settings';
import { renderSetup } from './ui/setup';
import { resetActs } from './ui/util';
import { renderWords } from './ui/words';
import { renderWrite } from './ui/write';

const root = document.getElementById('app')!;
type Screen = (root: HTMLElement) => (() => void) | void;
const screens: Record<string, Screen> = {
  '': renderHome, session: renderSetup, play: renderPlay, end: renderEnd,
  words: renderWords, progress: renderProgress, settings: renderSettings, write: renderWrite,
};

let cleanup: (() => void) | void;
let lastRoute: string | null = null;

function render(): void {
  cleanup?.();
  resetActs(root);
  const name = location.hash.replace(/^#\/?/, '');
  const scroll = window.scrollY;
  root.innerHTML = '';
  root.className = `screen s-${name || 'home'}`;
  cleanup = (screens[name] ?? renderHome)(root);
  window.scrollTo(0, name === lastRoute ? scroll : 0);
  lastRoute = name;
}

// Nouvelle version prête : on recharge (sauf en pleine session, où ça attend la prochaine ouverture).
if ('serviceWorker' in navigator) {
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController && !location.hash.startsWith('#/play')) location.reload();
  });
}

setRenderer(render);
window.addEventListener('hashchange', render);

(async () => {
  await loadState();
  render();
  if (navigator.onLine) await runSync();
})();
