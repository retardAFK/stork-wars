// Une partie en ligne, côté joueur : envoie ses commandes et met en scène ce que montre la copie du monde (shared/src/replica.ts)
import { Replica, SKILLS, STEP, armsOf, kindOf, foeTypeOf, stepBullets, type Fighter, type Level, type Lobby, type NetEvent, type Result, type Shot, type Sight, type Snapshot } from '@stork-wars/shared';
import { stopWind, tone } from '../effects/audio';
import { damageSmoke, smoke } from '../effects/particles';
import { gridAt } from '../engine/heights';
import { V, rv } from '../engine/math';
import { begin, showOver } from '../game/battle';
import { drawPlayer } from '../game/flight';
import { drawFoe, makeAlly, makeFoe, removeFoe } from '../game/foes';
import { type Input } from '../game/input';
import { player } from '../game/player';
import { S, allies, foes, world, type Ally, type Machine } from '../game/state';
import { aimCone, pickTarget } from '../game/targeting';
import { $ } from '../ui/dom';
import { toast } from '../ui/toast';
import { type Room } from './net';
import { takeOrders } from './orders';

let rep: Replica | null = null, room: Room | null = null, late = 0, seats: Lobby['seats'] = [];
const nameOf = (id: number) => seats.find(s => s.fighter === id)?.nom ?? 'Allié';
export const setSeats = (s: Lobby['seats']) => { seats = s; };
export const receive = (s: Snapshot) => rep?.receive(s);
/** Mesures pour les essais */
export const netStats = () => rep && { error: rep.error, view: rep.view, driven: rep.driven, others: rep.others.size };

export function startCoop(r: Room) {
  begin('coop'); room = r; late = 0; takeOrders();
  rep = new Replica({ kind: S.kind, arena: world.arena, height: gridAt, face: S, make, drop, emit });
  toast('Restez groupés : pour relever un allié abattu, vole 3 s à côté', 3200);
}
export function endCoop() { rep = null; room = null; }

function make(s: Sight): Fighter {
  const pos = V(s.pos.x, s.pos.y, s.pos.z);
  return s.team ? makeFoe(foeTypeOf(s.species), kindOf(s) ?? 'coq', pos, s.yaw) : makeAlly(kindOf(s)!, nameOf(s.id), pos);
}
function drop(f: Fighter) {
  const list: Machine[] = f.team ? foes : allies, i = list.indexOf(f as Machine); if (i < 0) return;
  list.splice(i, 1); removeFoe(f as Machine); if (S.target === f) S.target = null;
}
function emit(e: NetEvent | Shot) {
  const who = 'who' in e ? e.who : null, name = who && who !== S ? (who as Ally).name : '';
  switch (e.type) {
    case 'shot': if ('v' in e && e.v) world.bullets.push({ p: V(e.at.x, e.at.y, e.at.z), v: V(e.v.x, e.v.y, e.v.z), life: armsOf(e.by).life, dmg: 0, by: e.by }); return world.emit({ type: 'shot', by: e.by, at: e.at });
    case 'wave': toast(e.aces ? `Vague ${e.n} : ${e.aces > 1 ? `${e.aces} as ennemis arrivent` : 'un as ennemi arrive'}` : `Vague ${e.n}`, 2400); return;
    case 'cleared': toast(`Vague ${e.n} repoussée · +${e.points} · réparations`, 2600); [660, 880, 1320].forEach((f, i) => tone(f, 0.4, 0.1, 'sine', i * 0.1)); return;
    case 'down': if (who !== S) { toast(`${name} est à terre ! Reste à côté 3 s pour l’aider`, 2600); tone(440, 0.3, 0.12); tone(330, 0.4, 0.12, 'square', 0.25); } return;
    case 'saved': toast(who === S ? `${e.by === S ? 'Un allié' : (e.by as Ally).name} t’a relevé !` : e.by === S ? `Tu as relevé ${name} !` : `${name} est de retour`, 2000); [523, 784, 1047].forEach((f, i) => tone(f, 0.25, 0.1, 'sine', i * 0.08)); return;
    case 'out': if (who !== S) toast(`${name} est hors combat jusqu’à la fin de la vague`, 2000); return;
    case 'back': if (who === S) toast('De retour au combat !', 1500); return;
    default: world.emit(e);
  }
}

/** Avance d'une image. En pause, plus aucune commande ne part : le serveur passe l'oiseau en pilote automatique. */
export function stepCoop(dt: number, inp: Input) {
  if (!rep || !room) return;
  const flying = S.mode === 'play' && !S.down && rep.ready && room.connection.isOpen;
  S.hurt = Math.max(0, S.hurt - dt * 1.5);
  if (flying) pickTarget();
  for (late += dt; late >= STEP; late -= STEP) if (flying) {
    const { turn, climb, boost, dive, slow, fire } = inp;
    room.send('c', rep.step({ turn, climb, boost, dive, slow, fire, cone: aimCone(), target: S.target?.id ?? 0, ...takeOrders() }));
  }
  rep.advance(dt, late / STEP);
  showMe(dt, inp);
  world.fighters = [S, ...foes, ...allies].filter(f => !f.dead); world.missiles = rep.missiles; stepBullets(world, dt);
  for (const f of foes) drawFoe(f, dt);
  for (const a of allies) { status(a); a.bird.group.visible = !a.down?.out; if (!a.down?.out) drawFoe(a, dt); if (a.down && !a.down.out) smokeOf(a.pos); }
}
const smokeOf = (p: Fighter['pos']) => { if (Math.random() < 0.4) smoke.spawn(V(p.x, p.y, p.z), rv(3).setY(7), 0x3a3540, 1.4, 1.6, { grow: 2.2, a: 0.6 }); };
function status(a: Ally) {
  const s = rep!.sights.get(a.id), m = rep!.mates.find(m => m.id === a.id);
  a.down = s?.down ? { bleed: m?.bleed ?? 0, save: m?.save ?? 0, out: s.out } : null; a.away = !!s?.auto; a.kills = m?.kills ?? 0; a.name = nameOf(a.id);
}
function showMe(dt: number, inp: Input) {
  const r = rep!, { me } = r, g = r.game; if (!r.ready) return;
  const s = r.sight, m = r.mates.find(m => m.id === r.id), before = S.lock;
  S.wave = g.wave; S.score = g.score; S.next = g.next; S.kills = m?.kills ?? 0;
  S.down = me.dead ? { bleed: m?.bleed ?? 0, save: m?.save ?? 0, out: !!s?.out } : null;
  // hors combat, la caméra suit un allié encore en vol
  const pose = S.down?.out ? allies.find(a => !a.down) ?? r.shown : r.shown;
  S.pos.set(pose.pos.x, pose.pos.y, pose.pos.z); S.yaw = pose.yaw; S.pitch = pose.pitch; S.roll = pose.roll; S.speed = pose.speed;
  S.vel.set(Math.sin(S.yaw) * Math.cos(S.pitch), Math.sin(S.pitch), -Math.cos(S.yaw) * Math.cos(S.pitch)).multiplyScalar(S.speed);
  const { hp, missiles, decoys, spCd, spOn, turbo, charges, boost, move, dash, safe, lock, dead } = me;
  Object.assign(S, { hp, missiles, decoys, spCd, spOn, turbo, charges, boost, move, dash, safe, lock, dead }); S.ground = gridAt(S.pos.x, S.pos.z) ?? me.ground;
  if (S.down || S.target?.dead) S.target = null;
  if (before < 1 && S.lock >= 1 && S.target) tone(1500, 0.1, 0.08);
  const idle = r.driven || !!S.down; drawPlayer(dt, idle ? { climb: 0, dive: false } : inp); player.group.visible = !S.down?.out;
  if (S.down && !S.down.out) smokeOf(S.pos);
  if (!S.down) damageSmoke(S.pos, S.vel, 1 - S.hp / S.spec.hp);
  const lost = !room!.connection.isOpen; if (lost) { $('warn').hidden = false; $('warn').textContent = 'Connexion perdue, on te reconnecte…'; }
  else { const off = Math.hypot(S.pos.x - world.arena.x, S.pos.z - world.arena.z) > world.arena.r && !S.down; $('warn').hidden = !off; if (off) $('warn').textContent = 'Tu quittes la zone de combat'; }
}

/** Fin de partie : le bilan de l'escadrille */
export function showResult(r: Result) {
  if (S.game !== 'coop' || S.mode === 'menu') return;
  S.mode = 'over'; $('pause').hidden = true; stopWind();
  const best = Math.max(...r.team.map(t => t.kills));
  $('over').querySelector('h1')!.textContent = 'Escadrille abattue'; $('menu').textContent = 'Quitter le salon';
  $('result').replaceChildren(`Vague ${r.wave} · ${r.score} points · niveau ${SKILLS[r.level as Level].nom.toLowerCase()}`, ...r.team.map(t => {
    const line = document.createElement('span'); line.className = 'tally';
    line.append(Object.assign(document.createElement('b'), { textContent: t.nom + (t.kills === best && best > 0 && r.team.length > 1 ? ' ★' : '') }), `${t.kills} abattu${t.kills > 1 ? 's' : ''}${t.saves ? ` · ${t.saves} sauvetage${t.saves > 1 ? 's' : ''}` : ''}`); return line;
  }));
  showOver(); endCoop();
}
