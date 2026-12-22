import { MOVES, newCharges, newTurbo, waveList } from '@stork-wars/shared';
import { burst, initAudio, stopWind, tone } from '../effects/audio';
import { clearParticles, explode, sparks } from '../effects/particles';
import { clearTrails } from '../effects/trails';
import { phone } from '../engine/device';
import { ox } from '../engine/view';
import { cam } from './camera';
import { removeFoe, spawnFoe } from './foes';
import { keys } from './input';
import { rumble } from './pad';
import { player } from './player';
import { best, saveBest } from './record';
import { removeMissile } from './shots';
import { S, bullets, decoys, foes, missiles } from './state';
import { $ } from '../ui/dom';
import { renderHelp } from '../ui/help';
import { focusFirst, registerScreen } from '../ui/nav';
import { toast } from '../ui/toast';

export function nextWave() {
  S.wave++;
  const list = waveList(S.wave); list.forEach(spawnFoe);
  toast(list.includes('boss') ? `Vague ${S.wave} : un as ennemi arrive` : `Vague ${S.wave}`, 2400);
}
function clearBattle() {
  while (foes.length) { removeFoe(foes.pop()!); }
  while (missiles.length) removeMissile(0);
  bullets.length = 0; decoys.length = 0; clearParticles(); clearTrails(); S.target = null; S.lock = 0; S.dash = S.move = S.perch = null;
}
let helpTimer: ReturnType<typeof setTimeout> | undefined;
export function startBattle() {
  begin('survie'); toast('Les drones arrivent. Prépare-toi !', 2400);
}
/** Remet l'oiseau à neuf et entre en jeu, au-dessus de la zone choisie */
export function begin(game: typeof S.game) {
  clearBattle(); initAudio(); S.game = game; document.body.dataset.game = game;
  const spec = S.spec;
  S.mode = 'play'; S.hp = spec.hp; S.missiles = spec.missiles; S.decoys = 3; S.misT = S.decT = S.spCd = S.spOn = S.hurt = S.shake = 0;
  S.score = 0; S.wave = 0; S.next = 3; S.pitch = 0; S.roll = 0; S.speed = spec.cruise; S.yaw = 0;
  S.pos.set(S.arena.x, 150, S.arena.z + 420); S.ground = 0; cam.yaw = 0;
  S.migration = false; S.turbo = newTurbo(); S.charges = newCharges(); S.safe = 0;
  $('start').hidden = $('over').hidden = $('pause').hidden = true; $('hud').hidden = false; document.body.classList.add('flying');
  player.group.scale.setScalar(1.6);
  $('bname').textContent = spec.nom; $('spname').textContent = spec.sp; const stroll = game === 'balade';
  $('btn-power').textContent = stroll ? 'Se poser' : 'Pouvoir'; $('btn-decoy').textContent = stroll ? 'Migrer' : 'Leurre'; $('btn-missile').textContent = stroll ? 'Bec' : 'Missile';
  $('moves').innerHTML = '<b></b>'.repeat(MOVES.charges);
  $('mis').innerHTML = '<b></b>'.repeat(spec.missiles); $('decs').innerHTML = '<b></b>'.repeat(3);
  renderHelp(); $('help').hidden = false; clearTimeout(helpTimer); helpTimer = setTimeout(() => $('help').hidden = true, 12000);
  (document.activeElement as HTMLElement | null)?.blur(); landscape();
}
/** Sur téléphone : plein écran, en paysage quand le navigateur sait le faire */
function landscape() {
  if (phone && !document.fullscreenElement) document.documentElement.requestFullscreen?.().then(() => (screen.orientation as any).lock?.('landscape')).catch(() => {});
}
export function toMenu() {
  clearBattle(); S.mode = 'menu'; document.body.classList.remove('flying'); $('start').hidden = false; $('hud').hidden = true; $('pause').hidden = $('over').hidden = true;
  ox.clearRect(0, 0, innerWidth, innerHeight); stopWind();
}
export function pause(on: boolean) {
  if (on && S.mode !== 'play') return;
  if (!on && S.mode !== 'pause') return;
  S.mode = on ? 'pause' : 'play'; $('pause').hidden = !on; keys.clear(); stopWind();
  if (on) focusFirst();
}
function gameOver() {
  S.mode = 'over'; explode(S.pos, 1.4, 'BOUM !'); player.group.visible = false;
  const record = S.score > best; if (record) saveBest(S.score);
  $('result').textContent = `Vague ${S.wave} · ${S.score} points${record ? ' · nouveau record !' : ` · record : ${best}`}`;
  setTimeout(() => { if (S.mode === 'over') { $('over').hidden = false; $('hud').hidden = true; ox.clearRect(0, 0, innerWidth, innerHeight); focusFirst(); } }, 1200);
  stopWind();
}
export function hurt(dmg: number) {
  if (S.mode !== 'play' || S.dash || S.safe > 0) return;
  if (S.kind === 'cigogne' && S.spOn > 0) { dmg *= 0.2; tone(300, 0.15, 0.08, 'triangle'); }
  S.hp -= dmg; S.hurt = Math.min(1, S.hurt + dmg / 22); S.shake = Math.min(1, S.shake + dmg / 30);
  rumble(dmg / 14, 140); sparks(S.pos, 5, 25); burst(1400, 0.12, 0.25);
  if (S.hp <= 0) { S.hp = 0; gameOver(); }
}
registerScreen('pause', { back: () => pause(false) });
registerScreen('over', { back: toMenu });
if (phone) matchMedia('(orientation: portrait)').addEventListener('change', e => { if (e.matches && $('map').hidden) pause(true); });
