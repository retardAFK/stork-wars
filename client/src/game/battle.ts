import { waveList } from '@stork-wars/shared';
import { burst, initAudio, stopWind, tone } from '../effects/audio';
import { explode, fire, smoke, sparks } from '../effects/particles';
import { ox } from '../engine/view';
import { cam } from './camera';
import { disposeBird, spawnFoe } from './foes';
import { keys } from './input';
import { player } from './player';
import { best, saveBest } from './record';
import { removeMissile } from './shots';
import { S, bullets, decoys, foes, missiles } from './state';
import { $ } from '../ui/dom';
import { toast } from '../ui/toast';

export function nextWave() {
  S.wave++;
  const list = waveList(S.wave); list.forEach(spawnFoe);
  toast(list.includes('boss') ? `Vague ${S.wave} : un as ennemi arrive` : `Vague ${S.wave}`, 2400);
}
function clearBattle() {
  while (foes.length) { disposeBird(foes.pop()!.bird); }
  while (missiles.length) removeMissile(0);
  bullets.length = 0; decoys.length = 0; fire.clear(); smoke.clear(); S.target = null; S.lock = 0; S.dash = null;
}
let helpTimer: ReturnType<typeof setTimeout> | undefined;
export function startBattle() {
  clearBattle(); initAudio();
  const spec = S.spec;
  S.mode = 'play'; S.hp = spec.hp; S.missiles = spec.missiles; S.decoys = 3; S.misT = S.decT = S.spCd = S.spOn = S.hurt = S.shake = 0;
  S.score = 0; S.wave = 0; S.next = 3; S.pitch = 0; S.roll = 0; S.speed = spec.cruise; S.yaw = 0;
  S.pos.set(S.arena.x, 150, S.arena.z + 420); S.ground = 0; cam.yaw = 0;
  $('start').hidden = $('over').hidden = $('pause').hidden = true; $('hud').hidden = false;
  player.group.scale.setScalar(1.6);
  $('bname').textContent = spec.nom; $('spname').textContent = spec.sp;
  $('mis').innerHTML = '<b></b>'.repeat(spec.missiles); $('decs').innerHTML = '<b></b>'.repeat(3);
  $('help').hidden = false; clearTimeout(helpTimer); helpTimer = setTimeout(() => $('help').hidden = true, 12000);
  (document.activeElement as HTMLElement | null)?.blur();
  toast('Les drones arrivent. Prépare-toi !', 2400);
}
export function toMenu() {
  clearBattle(); S.mode = 'menu'; $('start').hidden = false; $('hud').hidden = true; $('pause').hidden = $('over').hidden = true;
  ox.clearRect(0, 0, innerWidth, innerHeight); stopWind();
}
export function pause(on: boolean) {
  if (on && S.mode !== 'play') return;
  if (!on && S.mode !== 'pause') return;
  S.mode = on ? 'pause' : 'play'; $('pause').hidden = !on; keys.clear(); stopWind();
}
function gameOver() {
  S.mode = 'over'; explode(S.pos, 1.4); player.group.visible = false;
  const record = S.score > best; if (record) saveBest(S.score);
  $('result').textContent = `Vague ${S.wave} · ${S.score} points${record ? ' · nouveau record !' : ` · record : ${best}`}`;
  setTimeout(() => { if (S.mode === 'over') { $('over').hidden = false; $('hud').hidden = true; ox.clearRect(0, 0, innerWidth, innerHeight); } }, 1200);
  stopWind();
}
export function hurt(dmg: number) {
  if (S.mode !== 'play' || S.dash) return;
  if (S.kind === 'cigogne' && S.spOn > 0) { dmg *= 0.2; tone(300, 0.15, 0.08, 'triangle'); }
  S.hp -= dmg; S.hurt = Math.min(1, S.hurt + dmg / 22); S.shake = Math.min(1, S.shake + dmg / 30);
  sparks(S.pos, 5, 25); burst(1400, 0.12, 0.25);
  if (S.hp <= 0) { S.hp = 0; gameOver(); }
}
