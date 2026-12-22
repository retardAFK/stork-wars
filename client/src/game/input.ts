import { toggleMute } from '../effects/audio';
import { clamp } from '../engine/math';
import { canvas } from '../engine/scene';
import { dropDecoys, fireMissile, special } from './actions';
import { pause, startBattle, toMenu } from './battle';
import { cam } from './camera';
import { S } from './state';
import { cycleTarget } from './targeting';
import { $ } from '../ui/dom';
import { toast } from '../ui/toast';

export const keys = new Set<string>();
export function press(code: string): void {
  if (code === 'KeyP' || code === 'Escape') return S.mode === 'pause' ? pause(false) : pause(true);
  if (code === 'KeyN') return toast(toggleMute() ? 'Son coupé' : 'Son activé', 900);
  if (S.mode !== 'play') return;
  if (code === 'KeyR') fireMissile();
  if (code === 'KeyG') dropDecoys();
  if (code === 'KeyE') special();
  if (code === 'Tab') cycleTarget();
  if (code === 'KeyV') S.view = (S.view + 1) % 3;
  if (code === 'KeyH') $('help').hidden = !$('help').hidden;
}
addEventListener('keydown', e => {
  if ((e.target as HTMLElement).tagName === 'SELECT') return;
  if (S.mode === 'play' && (e.code === 'Space' || e.code === 'Tab' || e.code.startsWith('Arrow'))) e.preventDefault();
  keys.add(e.code);
  if (!e.repeat) press(e.code);
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });
document.querySelectorAll<HTMLElement>('[data-hold]').forEach(b => {
  b.onpointerdown = () => keys.add(b.dataset.hold!);
  b.onpointerup = b.onpointercancel = b.onpointerleave = () => keys.delete(b.dataset.hold!);
});
document.querySelectorAll<HTMLElement>('[data-tap]').forEach(b => b.onpointerdown = () => press(b.dataset.tap!));
const stick = { x: 0, y: 0, id: null as number | null, sx: 0, sy: 0 };
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('pointerdown', e => {
  if (e.pointerType === 'touch') { stick.id = e.pointerId; stick.sx = e.clientX; stick.sy = e.clientY; return; }
  if (e.button === 0) keys.add('Mouse0');
  if (e.button === 2) press('KeyR');
});
canvas.addEventListener('pointermove', e => { if (e.pointerId === stick.id) { stick.x = clamp((e.clientX - stick.sx) / 70, -1, 1); stick.y = clamp((stick.sy - e.clientY) / 70, -1, 1); } });
export const release = (e: PointerEvent) => { if (e.pointerId === stick.id) { stick.id = null; stick.x = stick.y = 0; } if (e.pointerType !== 'touch') keys.delete('Mouse0'); };
addEventListener('pointerup', release); addEventListener('pointercancel', release);
canvas.addEventListener('wheel', e => { e.preventDefault(); cam.dist = clamp(cam.dist * Math.exp(e.deltaY * 0.001), 7, 45); }, { passive: false });
$('go').onclick = startBattle; $('again').onclick = startBattle; $('menu').onclick = toMenu; $('quit').onclick = toMenu; $('resume').onclick = () => pause(false);

export const down = (...c: string[]) => c.some(k => keys.has(k)) ? 1 : 0;
let padPrev: boolean[] = [];
export type Input = ReturnType<typeof input>;
export function input() {
  const pad = navigator.getGamepads?.()?.[0];
  const dz = (v = 0) => Math.abs(v) > 0.15 ? v : 0, btn = (i: number) => !!pad?.buttons[i]?.pressed;
  if (pad) {
    for (const [i, code] of [[2, 'KeyR'], [3, 'KeyE'], [4, 'KeyG'], [9, 'KeyP'], [12, 'Tab']] as const) { if (btn(i) && !padPrev[i]) press(code); padPrev[i] = btn(i); }
  }
  return {
    turn: clamp(down('ArrowRight', 'KeyD') - down('ArrowLeft', 'KeyA') + stick.x + dz(pad?.axes[0]), -1, 1),
    climb: clamp(down('ArrowUp', 'KeyW') - down('ArrowDown', 'KeyS') + stick.y - dz(pad?.axes[1]), -1, 1),
    boost: !!down('Space') || btn(0),
    dive: !!down('ShiftLeft', 'ShiftRight') || btn(1),
    slow: !!down('KeyX') || btn(6),
    fire: !!down('KeyF', 'Mouse0') || btn(5) || btn(7),
  };
}
