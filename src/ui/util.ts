export function esc(s: string | number | undefined | null): string {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

export function frDate(d: Date): string {
  const s = d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function fmtNum(n: number, digits = 1): string {
  return (Math.round(n * 10 ** digits) / 10 ** digits).toString().replace('.', ',');
}

export function mmss(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const svg = (body: string, size = 24) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const ICON = {
  home: svg('<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>'),
  session: svg('<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 9.5l5 2.5-5 2.5z"/>'),
  words: svg('<path d="M8 6h13M8 12h13M8 18h13"/><path d="M3 6h.01M3 12h.01M3 18h.01"/>'),
  progress: svg('<path d="M5 20V10M12 20V4M19 20v-7"/>'),
  gear: svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/>'),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 40),
  cross: svg('<path d="M6 6l12 12M18 6L6 18"/>', 40),
  undo: svg('<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/>', 22),
  speaker: svg('<path d="M11 5L6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 010 7M18.5 5.5a9 9 0 010 13"/>', 22),
  close: svg('<path d="M6 6l12 12M18 6L6 18"/>', 22),
  flame: svg('<path d="M12 3c1 4 5 5 5 10a5 5 0 01-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-9z"/>', 18),
};

export type NavName = 'home' | 'session' | 'words' | 'progress';

export function navHtml(active: NavName): string {
  const items: [NavName, string, string][] = [
    ['home', 'Accueil', ICON.home],
    ['session', 'Session', ICON.session],
    ['words', 'Mots', ICON.words],
    ['progress', 'Progression', ICON.progress],
  ];
  return `<nav class="nav">${items
    .map(([k, label, icon]) => `<a href="#/${k === 'home' ? '' : k}" class="${k === active ? 'on' : ''}">${icon}<span>${label}</span></a>`)
    .join('')}</nav>`;
}

export function toast(msg: string, ms = 2400): void {
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), ms);
}

type Handlers = Record<string, (el: HTMLElement, ev: Event) => void>;
const acts = new WeakMap<HTMLElement, Handlers>();
const installed = new WeakSet<HTMLElement>();

/** Boutons à `data-act` : un seul écouteur par conteneur, dont les actions sont remplacées à chaque écran. */
export function onAct(root: HTMLElement, handlers: Handlers): void {
  acts.set(root, handlers);
  if (installed.has(root)) return;
  installed.add(root);
  root.addEventListener('click', (ev) => {
    const el = (ev.target as HTMLElement).closest<HTMLElement>('[data-act]');
    if (el && root.contains(el)) acts.get(root)?.[el.dataset.act!]?.(el, ev);
  });
}

export function resetActs(root: HTMLElement): void {
  acts.set(root, {});
}
