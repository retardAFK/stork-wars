// Menus sans souris : le stick ou la croix déplace la sélection, A valide, B revient
type Handler = (held: boolean[], ax: number, ay: number, edge: boolean[]) => boolean;
interface Screen { back?: () => void; pad?: Handler }
const screens = new Map<string, Screen>();
/** Déclare ce que fait « retour » sur un écran, et s'il gère lui-même la manette */
export const registerScreen = (id: string, s: Screen) => { screens.set(id, s); };
export const topScreen = () => [...document.querySelectorAll<HTMLElement>('.screen')].filter(s => !s.hidden).at(-1) ?? null;
export function back() {
  const pop = document.querySelector<HTMLElement>('[popover]:popover-open'); if (pop) return pop.hidePopover();
  const s = topScreen(); if (s) screens.get(s.id)?.back?.();
}

// Pendant la réattribution d'une commande, le prochain bouton va à l'écran des réglages
let capture: ((button: number | null) => void) | null = null;
export const capturing = () => !!capture;
export const captureButton = (f: typeof capture) => { capture = f; };

const usable = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>('button, select, input')]
  .filter(e => !(e as HTMLButtonElement).disabled && e.offsetParent !== null);
export function focusFirst(root = topScreen()) { const list = root ? usable(root) : []; (list.find(e => e.classList.contains('big')) ?? list[0])?.focus(); }

function move(dx: number, dy: number) {
  const root = topScreen(); if (!root) return;
  const list = usable(root), cur = document.activeElement as HTMLElement;
  if (!list.includes(cur)) return focusFirst(root);
  if (dx && cur instanceof HTMLSelectElement) {
    cur.selectedIndex = (cur.selectedIndex + dx + cur.length) % cur.length;
    cur.dispatchEvent(new Event('change', { bubbles: true })); return;
  }
  const a = cur.getBoundingClientRect(); let best: HTMLElement | null = null, score = Infinity;
  for (const e of list) if (e !== cur) {
    const b = e.getBoundingClientRect();
    const x = b.x + b.width / 2 - a.x - a.width / 2, y = b.y + b.height / 2 - a.y - a.height / 2;
    const along = x * dx + y * dy, off = Math.abs(dx ? y : x);
    // sur une même ligne seulement pour gauche et droite, toute ligne suivante pour haut et bas
    if (along < 4 || (dx && off > (a.height + b.height) / 2)) continue;
    const s = along + off * (dx ? 1 : 0.35); if (s < score) { score = s; best = e; }
  }
  best?.focus(); best?.scrollIntoView({ block: 'nearest' });
}
let repeat = 0, last = '', clockT = 0;
export function navigate(held: boolean[], edge: boolean[], ax: number, ay: number) {
  if (capture) { const i = edge.indexOf(true); if (i >= 0) capture(i); return; }
  const now = performance.now() / 1000, dt = Math.min(0.1, now - clockT); clockT = now;
  const root = topScreen(); if (!root) return;
  if (edge[1]) return back();
  if (edge[9] && root.id !== 'start') return back();
  if (screens.get(root.id)?.pad?.(held, ax, ay, edge)) return;
  const x = held[15] || ax > 0.55 ? 1 : held[14] || ax < -0.55 ? -1 : 0, y = held[13] || ay > 0.55 ? 1 : held[12] || ay < -0.55 ? -1 : 0;
  const dir = y ? `0,${y}` : x ? `${x},0` : '';
  repeat -= dt;
  if (dir && (dir !== last || repeat <= 0)) { repeat = dir === last ? 0.13 : 0.38; move(y ? 0 : x, y); }
  last = dir;
  if (edge[0]) {
    const cur = document.activeElement as HTMLElement;
    if (!root.contains(cur)) focusFirst(root);
    else if (cur instanceof HTMLSelectElement) move(1, 0);
    else cur.click();
  }
}
