import '@fontsource/saira-stencil-one/latin-400.css';
import '@fontsource/sofia-sans-condensed/latin-600.css';
import '@fontsource/sofia-sans-condensed/latin-800.css';
import './home.css';
import { ARENES, BIRDS, SKILLS, type BirdKind, type BirdSpec, type GameId, type Level } from '@stork-wars/shared';
import { toLocal } from '../engine/geo';
import { hcache, loadGrid } from '../engine/heights';
import { pickBird } from '../game/player';
import { S } from '../game/state';
import { $ } from './dom';
import { MODES, type Mode } from './modes';
import { bindHome, openSalon } from '../online/salon';
import { toast } from './toast';

// Zone de combat
ARENES.forEach(([n], i) => $('arena').append(new Option(n, String(i))));
function setArena(i: number) { const [, lat, lon] = ARENES[i]; S.arena.copy(toLocal(lat, lon, 0)); void loadGrid(i, S.arena.x, S.arena.z); }
setArena(0);
const arena = $<HTMLSelectElement>('arena');
arena.onchange = () => { setArena(+arena.value); hcache.clear(); };

/** Ligne d'une liste de l'accueil : un bouton, et un détail visible quand le bouton a la classe « on » */
function choice(list: string, name: string, detail: string, onclick: () => void) {
  const li = document.createElement('li'), button = document.createElement('button');
  button.append(Object.assign(document.createElement('span'), { textContent: name })); button.onclick = onclick;
  li.append(button); li.insertAdjacentHTML('beforeend', `<div class="detail">${detail}</div>`);
  $(list).append(li);
  return button;
}
const mark = (buttons: Iterable<HTMLButtonElement>, chosen?: HTMLButtonElement) => {
  for (const b of buttons) { b.classList.toggle('on', b === chosen); b.setAttribute('aria-pressed', String(b === chosen)); }
};

// Niveau des bots, gardé d'une visite à l'autre
const LEVEL = 'stork-wars-niveau', LEVELS = Object.keys(SKILLS) as Level[];
try { S.level = LEVELS.find(l => l === localStorage.getItem(LEVEL)) ?? S.level; } catch {}
function levelPicker() {
  const box = document.createElement('div'); box.className = 'levels'; box.role = 'group'; box.ariaLabel = 'Niveau des ennemis';
  const show = () => { for (const b of box.children) b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.level === S.level)); };
  for (const l of LEVELS) {
    const b = document.createElement('button'); b.dataset.level = l; b.append(Object.assign(document.createElement('span'), { textContent: SKILLS[l].nom }));
    b.onclick = () => { S.level = l; show(); try { localStorage.setItem(LEVEL, l); } catch {} };
    box.append(b);
  }
  show(); return box;
}

/** Un mode en ligne s'ouvre dès que son serveur répond, et se ferme s'il s'arrête */
async function watch(mode: Mode, block: (why: string | null) => void) {
  const invite = new URLSearchParams(location.search).get('salon')?.toUpperCase().match(/^[A-Z]{4}$/)?.[0], wanted = new URLSearchParams(location.search).get('mode') ?? 'coop';
  for (let first = true; ; first = false) {
    if (S.mode === 'menu' && !document.hidden) {
      const why = await mode.blocked!(); block(why); if (why !== null && modeButtons.get(mode)?.classList.contains('on')) pickMode(MODES[0]);
      if (first && invite && (MODES.some(m => m.blocked && m.id === wanted) ? mode.id === wanted : mode.id === 'coop')) { history.replaceState(null, '', location.pathname); if (why === null) { pickMode(mode); openSalon(mode.id as GameId, invite); } else toast('Le jeu en ligne n’est pas disponible pour le moment', 3000); }
    }
    await new Promise(r => setTimeout(r, 30000));
  }
}
// Modes de jeu
const go = $<HTMLButtonElement>('go'), modeButtons = new Map<Mode, HTMLButtonElement>();
function pickMode(mode: Mode) {
  mark(modeButtons.values(), modeButtons.get(mode));
  go.textContent = mode.action; go.onclick = () => mode.start?.();
}
for (const mode of MODES) {
  const button = choice('modes', mode.nom, `<p>${mode.desc}</p>`, () => pickMode(mode));
  const note = document.createElement('small'), block = (why: string | null) => { button.disabled = why !== null; button.title = why === null ? '' : mode.desc; note.textContent = why ?? ''; note.hidden = why === null; };
  button.firstElementChild!.append(' ', note); block(mode.start && !mode.blocked ? null : mode.blocked ? '' : 'Bientôt');
  if (mode.blocked) watch(mode, block);
  if (mode.bots) button.nextElementSibling!.append(levelPicker());
  modeButtons.set(mode, button);
}
$('modes').style.setProperty('--count', String(MODES.length));   // une colonne par mode sur téléphone
pickMode(MODES.find(m => m.start)!);

// Oiseaux
const kinds = Object.keys(BIRDS) as BirdKind[], birdButtons = new Map<BirdKind, HTMLButtonElement>();
const stats = (text: string) => text.split('\n').map(line => {
  const [name, squares] = line.split(/\s+/), value = squares.split('■').length - 1;
  return `<dt>${name.replace('Maniab.', 'Agilité')}</dt><dd role="img" aria-label="${value} sur ${squares.length}">${[...squares].map((_, i) => `<i${i < value ? ' class="on"' : ''}></i>`).join('')}</dd>`;
}).join('');
function chooseBird(kind: BirdKind) { pickBird(kind); mark(birdButtons.values(), birdButtons.get(kind)); }
for (const [k, b] of Object.entries(BIRDS) as [BirdKind, BirdSpec][]) {
  const button = choice('birds', b.nom, `<strong>${b.nom}</strong><p>${b.desc}</p><dl>${stats(b.stats)}</dl>`, () => chooseBird(k));
  const portrait = document.createElement('canvas'); portrait.width = 320; portrait.height = 200; portrait.dataset.kind = k;   // dessiné par home.ts
  button.prepend(portrait); birdButtons.set(k, button);
}
chooseBird('cigogne');
bindHome({ pickBird: chooseBird, pickArena: i => { if (+arena.value !== i) { arena.value = String(i); setArena(i); hcache.clear(); } } });

const turn = (by: number) => chooseBird(kinds[(kinds.indexOf(S.kind) + by + kinds.length) % kinds.length]);
addEventListener('keydown', e => {
  if (S.mode !== 'menu' || (e.target as HTMLElement).tagName === 'SELECT') return;
  if (e.code === 'ArrowRight') turn(1);
  if (e.code === 'ArrowLeft') turn(-1);
});
// Glisser sur l'oiseau fait tourner l'escadrille
let from: number | null = null;
$('perch').onpointerdown = e => { from = e.clientX; $('perch').setPointerCapture(e.pointerId); };
$('perch').onpointerup = e => { if (from !== null && Math.abs(e.clientX - from) > 40) turn(e.clientX < from ? 1 : -1); from = null; };
$('perch').onpointercancel = () => { from = null; };
