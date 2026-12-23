import { ARENA_R, MOVES, SKILLS, outfit, waveList } from '@stork-wars/shared';
import { initAudio, stopWind } from '../effects/audio';
import { clearParticles, explode } from '../effects/particles';
import { clearTrails } from '../effects/trails';
import { phone } from '../engine/device';
import { ox } from '../engine/view';
import { cam } from './camera';
import { removeFoe, spawnFoe } from './foes';
import { keys } from './input';
import { clearMarks } from './marks';
import { player } from './player';
import { bestOf, saveBest } from './record';
import { drawShots } from './projectiles';
import { S, allies, foes, isVersus, online, versus, world } from './state';
import { $ } from '../ui/dom';
import { renderHelp } from '../ui/help';
import { focusFirst, registerScreen } from '../ui/nav';
import { toast } from '../ui/toast';

export function nextWave() {
  S.wave++;
  const list = waveList(S.wave), aces = list.filter(t => t === 'boss').length; list.forEach(spawnFoe);
  toast(aces ? `Vague ${S.wave} : ${aces > 1 ? `${aces} as ennemis arrivent` : 'un as ennemi arrive'}` : `Vague ${S.wave}`, 2400);
}
function clearBattle() {
  while (foes.length) removeFoe(foes.pop()!);
  while (allies.length) removeFoe(allies.pop()!);
  world.fighters = []; world.bullets = []; world.missiles = []; world.decoys = []; drawShots(); clearParticles(); clearTrails(); clearMarks(); S.target = null; S.lock = 0; S.dash = S.move = S.perch = S.down = null;
  Object.assign(versus, { rows: [], score: [0, 0], left: 0, royale: null, bonus: [], killer: '' }); versus.pings.clear(); $('feed').replaceChildren(); $('board').replaceChildren();
}
let helpTimer: ReturnType<typeof setTimeout> | undefined;
export function startBattle() {
  begin('survie'); toast(`Niveau ${SKILLS[S.level].nom.toLowerCase()}. Les drones arrivent !`, 2400);
}
/** Remet l'oiseau à neuf et entre en jeu, au-dessus de la zone choisie */
export function begin(game: typeof S.game) {
  clearBattle(); initAudio(); S.game = game; document.body.dataset.game = game;
  const spec = S.spec;
  outfit(S, spec, S.kind); S.mode = 'play'; S.hurt = S.shake = 0;
  S.score = 0; S.wave = 0; S.kills = 0; S.next = 3; S.yaw = 0;
  S.pos.set(S.arena.x, 150, S.arena.z + 420); S.ground = 0; cam.yaw = 0;
  S.migration = false; world.replica = online(); world.arena = { x: S.arena.x, z: S.arena.z, r: ARENA_R }; world.fighters.push(S);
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
/** Retour à l'accueil. `stay` : on garde sa place dans le salon en ligne. */
export function toMenu(stay: unknown = false) {
  if (stay !== true) dispatchEvent(new Event('accueil'));
  clearBattle(); S.mode = 'menu'; document.body.classList.remove('flying'); $('start').hidden = false; $('hud').hidden = true; $('pause').hidden = $('over').hidden = true;
  ox.clearRect(0, 0, innerWidth, innerHeight); stopWind();
}
export function pause(on: boolean) {
  if (on && S.mode !== 'play') return;
  if (!on && S.mode !== 'pause') return;
  const net = online(); $('pause-note').hidden = !net; $('quit').textContent = net ? 'Quitter la partie' : "Changer d'oiseau ou de zone";
  S.mode = on ? 'pause' : 'play'; $('pause').hidden = !on; keys.clear(); stopWind();
  if (on) focusFirst();
}
export function gameOver() {
  S.mode = 'over'; explode(S.pos, 1.4, 'BOUM !'); player.group.visible = false;
  $('over').querySelector('h1')!.textContent = 'Oiseau abattu'; $('menu').textContent = "Changer d'oiseau ou de zone";
  const best = bestOf(S.level), record = S.score > best; if (record) saveBest(S.level, S.score);
  $('result').textContent = `Niveau ${SKILLS[S.level].nom.toLowerCase()} · vague ${S.wave} · ${S.kills} ennemi${S.kills > 1 ? 's' : ''} abattu${S.kills > 1 ? 's' : ''} · ${S.score} points${record ? ' · nouveau record !' : ` · record : ${best}`}`;
  showOver();
}
export function showOver() {
  if (!isVersus()) $('over').classList.remove('won');
  setTimeout(() => { if (S.mode === 'over') { $('over').hidden = false; $('hud').hidden = true; ox.clearRect(0, 0, innerWidth, innerHeight); focusFirst(); } }, 1200);
  stopWind();
}
registerScreen('pause', { back: () => pause(false) });
registerScreen('over', { back: () => toMenu() });
if (phone) matchMedia('(orientation: portrait)').addEventListener('change', e => { if (e.matches && $('map').hidden) pause(true); });
