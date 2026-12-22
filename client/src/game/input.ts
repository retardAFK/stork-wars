import { type MoveKind } from '@stork-wars/shared';
import { toggleMute } from '../effects/audio';
import { clamp } from '../engine/math';
import { canvas } from '../engine/scene';
import { dropDecoys, fireMissile, special } from './actions';
import { startBattle, toMenu, pause } from './battle';
import { actionOfKey, autoFire, keyMap, padMap, prefs, setDevice, type Action } from './bindings';
import { cam, lookAround } from './camera';
import { startMove } from './moves';
import { getPad } from './pad';
import { S, online } from './state';
import { clatter, toggleMigration, togglePerch } from './stroll';
import { aimed, cycleTarget } from './targeting';
import { ping } from '../online/match';
import { playAgain } from '../online/salon';
import { $ } from '../ui/dom';
import { toggleMap } from '../ui/map';
import { back, capturing, navigate, topScreen } from '../ui/nav';
import { toast } from '../ui/toast';

export const keys = new Set<string>();
const touch = new Set<Action>();
const FIGURE: Partial<Record<Action, MoveKind>> = { left: 'left', right: 'right', up: 'loop', down: 'turn' };

export function press(a: Action): void {
  if (a === 'pause') return S.mode === 'play' ? pause(true) : back();
  if (a === 'mute') return toast(toggleMute() ? 'Son coupé' : 'Son activé', 900);
  if (a === 'map') return toggleMap();
  if (S.mode !== 'play') return;
  if (a === 'view') S.view = (S.view + 1) % 3;
  if (a === 'help') $('help').hidden = !$('help').hidden;
  if (S.game === 'balade') { 
    if (a === 'power') togglePerch();
    if (a === 'decoy') toggleMigration();
    if (a === 'missile') clatter();
    return;
  }
  if (a === 'missile') fireMissile();
  if (a === 'decoy') dropDecoys();
  if (a === 'power') special();
  if (a === 'target') cycleTarget();
  if (a === 'ping') ping();
}

// Clavier. Double appui sur une direction, ou touche « figure » + direction.
const lastTap = { a: '' as Action | '', t: 0 };
const typing = (e: Event) => /^(SELECT|INPUT)$/.test((e.target as HTMLElement).tagName ?? '');
addEventListener('keydown', e => {
  if (capturing()) return;
  const a = actionOfKey(e.code);
  if (typing(e) && a !== 'pause') return;
  if (typing(e) && e.code !== 'Escape') return;
  if (S.mode === 'play' && a) e.preventDefault();
  keys.add(e.code); setDevice('keys');
  if (e.repeat || !a) return;
  const f = FIGURE[a];
  if (f && S.mode === 'play') {
    const held = keyMap.figure.some(k => keys.has(k)), now = performance.now();
    const twice = prefs.doubleTap && lastTap.a === a && now - lastTap.t < 280;
    lastTap.a = twice ? '' : a; lastTap.t = now;
    if (held || twice) startMove(f);
  }
  press(a);
});
addEventListener('keyup', e => keys.delete(e.code));
const releaseAll = () => { keys.clear(); touch.clear(); };
addEventListener('blur', releaseAll);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });

// Souris
canvas.addEventListener('contextmenu', e => e.preventDefault());
// En Balade, glisser à la souris fait tourner la caméra autour de l'oiseau
canvas.addEventListener('pointermove', e => { if (S.game === 'balade' && S.mode === 'play' && e.pointerType !== 'touch' && e.buttons & 1) lookAround(e.movementX * -0.006, e.movementY * 0.004); });
canvas.addEventListener('wheel', e => { e.preventDefault(); cam.dist = clamp(cam.dist * Math.exp(e.deltaY * 0.001), 7, 45); }, { passive: false });

// Tactile : la moitié gauche de l'écran est un stick, un glissé rapide à droite lance une figure
document.querySelectorAll<HTMLElement>('[data-act]').forEach(b => {
  const a = b.dataset.act as Action, hold = 'hold' in b.dataset;
  b.addEventListener('contextmenu', e => e.preventDefault());
  // ouvrir un écran dès l'appui laisserait le relâchement toucher un bouton de cet écran
  if (a === 'map' || a === 'pause') { b.onclick = () => { setDevice('touch'); press(a); }; return; }
  b.onpointerdown = e => { e.preventDefault(); setDevice(e.pointerType === 'touch' ? 'touch' : 'keys'); b.classList.add('on'); hold ? touch.add(a) : press(a); };
  b.onpointerup = b.onpointercancel = b.onpointerleave = () => { b.classList.remove('on'); touch.delete(a); };
});
const REACH = 56;
const stick = { x: 0, y: 0, id: null as number | null, sx: 0, sy: 0 };
const swipe = { id: null as number | null, sx: 0, sy: 0, t: 0 };
const base = $('stick'), knob = base.firstElementChild as HTMLElement;
function drawStick() {
  base.classList.toggle('on', stick.id !== null);
  base.style.translate = stick.id === null ? '' : `${stick.sx}px ${stick.sy}px`;
  knob.style.transform = `translate(${stick.x * REACH}px, ${-stick.y * REACH}px)`;
}
canvas.addEventListener('pointerdown', e => {
  if (e.pointerType === 'touch') {
    setDevice('touch');
    if (e.clientX < innerWidth * 0.45 && stick.id === null) { stick.id = e.pointerId; stick.sx = e.clientX; stick.sy = e.clientY; drawStick(); }
    else if (e.clientX >= innerWidth * 0.45) { swipe.id = e.pointerId; swipe.sx = e.clientX; swipe.sy = e.clientY; swipe.t = performance.now(); }
    return;
  }
  setDevice('keys'); keys.add('Mouse' + e.button);
  if (e.button === 2) press('missile');
});
canvas.addEventListener('pointermove', e => {
  if (e.pointerId === stick.id) {
    const dx = (e.clientX - stick.sx) / REACH, dy = (stick.sy - e.clientY) / REACH, l = Math.max(1, Math.hypot(dx, dy));
    stick.x = dx / l; stick.y = dy / l; drawStick();
  }
  if (e.pointerId === swipe.id) {
    const dx = e.clientX - swipe.sx, dy = e.clientY - swipe.sy;
    if (Math.hypot(dx, dy) < 44) return;
    if (performance.now() - swipe.t < 400) startMove(Math.abs(dx) > Math.abs(dy) ? dx < 0 ? 'left' : 'right' : dy < 0 ? 'loop' : 'turn');
    swipe.id = null;
  }
});
const release = (e: PointerEvent) => {
  if (e.pointerId === stick.id) { stick.id = null; stick.x = stick.y = 0; drawStick(); }
  if (e.pointerId === swipe.id) swipe.id = null;
  if (e.pointerType !== 'touch') keys.delete('Mouse' + e.button);
};
addEventListener('pointerup', release); addEventListener('pointercancel', release);

$('again').onclick = () => online() ? playAgain() : startBattle(); $('menu').onclick = $('quit').onclick = () => toMenu(); $('resume').onclick = () => pause(false);

// Manette
const padPrev: boolean[] = [], wait = new Set<number>();   // wait : boutons déjà tenus au changement d'écran, ignorés jusqu'au relâchement
let flick = true, screenBefore: unknown = null;
const dz = (v = 0) => Math.abs(v) > 0.15 ? (v - Math.sign(v) * 0.15) / 0.85 : 0;
const down = (a: Action) => keyMap[a].some(k => keys.has(k)) || touch.has(a) ? 1 : 0;

export type Input = ReturnType<typeof input>;
export function input() {
  const pad = getPad(), playing = S.mode === 'play', screen = playing || topScreen();
  const raw = pad ? pad.buttons.map(b => b.pressed || b.value > 0.4) : [];
  if (screen !== screenBefore) { screenBefore = screen; raw.forEach((v, i) => v && wait.add(i)); }
  raw.forEach((v, i) => { if (!v) wait.delete(i); });
  const held = raw.map((v, i) => v && !wait.has(i));
  const btn = (a: Action) => padMap[a] !== undefined && !!held[padMap[a]!];
  let [ax, ay, rx, ry] = [0, 0, 0, 0];
  if (pad) {
    [ax, ay, rx, ry] = [0, 1, 2, 3].map(i => dz(pad.axes[i]));
    if (raw.some(Boolean) || Math.hypot(ax, ay, rx, ry) > 0.4) setDevice('pad');
    const edge = held.map((v, i) => v && !padPrev[i]);
    if (playing) {
      for (const a of Object.keys(padMap) as Action[]) if (edge[padMap[a]!]) press(a);
      const l = Math.hypot(rx, ry);
      if (flick && l > 0.65) { flick = false; startMove(Math.abs(rx) > Math.abs(ry) ? rx < 0 ? 'left' : 'right' : ry < 0 ? 'loop' : 'turn'); }
      if (l < 0.3) flick = true;
    } else navigate(held, edge, ax, ay);
    held.forEach((v, i) => padPrev[i] = v);
  }
  const climb = clamp(down('up') - down('down') + stick.y - ay, -1, 1), brake = !!down('slow') || btn('slow');
  // à la manette et au doigt, freiner en poussant vers le bas devient un piqué
  const plunge = (touch.has('slow') || btn('slow')) && climb < -0.5;
  return {
    turn: clamp(down('right') - down('left') + stick.x + ax, -1, 1), climb,
    boost: !!down('turbo') || btn('turbo'),
    dive: !!down('dive') || btn('dive') || plunge,
    slow: brake && !plunge,
    fire: !!down('guns') || btn('guns') || (autoFire() && aimed()),
  };
}
