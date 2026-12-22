// Une partie en ligne, côté joueur : envoie ses commandes et met en scène ce que montre la copie du monde (shared/src/replica.ts)
import { Replica, SKILLS, STEP, armsOf, kindOf, foeTypeOf, readCoop, readMate, readRoyale, readScore, readTeams, stepBullets, type Fighter, type GameId, type Level, type Line, type Lobby, type NetEvent, type Packed, type Result, type Shot, type Sight, type Snapshot } from '@stork-wars/shared';
import { stopWind, tone } from '../effects/audio';
import { damageSmoke, smoke } from '../effects/particles';
import { gridAt } from '../engine/heights';
import { V, rv } from '../engine/math';
import { T } from '../engine/time';
import { begin, showOver } from '../game/battle';
import { drawPlayer } from '../game/flight';
import { drawFoe, makeAlly, makeFoe, makeRival, removeFoe } from '../game/foes';
import { type Input } from '../game/input';
import { player } from '../game/player';
import { BONUS_LOOK } from '../game/zone';
import { S, allies, foes, isVersus, online, versus, world, type Ally, type Machine } from '../game/state';
import { aimCone, pickTarget } from '../game/targeting';
import { $ } from '../ui/dom';
import { feed } from '../ui/feed';
import { toast } from '../ui/toast';
import { type Room } from './net';
import { takeOrders } from './orders';

let rep: Replica | null = null, room: Room | null = null, late = 0, seats: Lobby['seats'] = [], bots = new Map<number, string>();
const nameOf = (id: number) => seats.find(s => s.fighter === id)?.nom ?? bots.get(id) ?? 'Pilote';
export const setSeats = (l: Lobby) => { seats = l.seats; bots = new Map(l.bots); };
export const receive = (s: Snapshot) => rep?.receive(s);
/** Numéro de l'oiseau du joueur sur le serveur */
export const netId = () => rep?.id ?? 0;
/** Mesures pour les essais */
export const netStats = () => rep && { error: rep.error, view: rep.view, driven: rep.driven, others: rep.others.size };

const HELLO: Record<GameId, string> = {
  coop: 'Restez groupés : pour relever un allié abattu, vole 3 s à côté',
  equipes: 'Première équipe à 50 éliminations. Les oiseaux sombres sont vos ennemis !',
  royale: 'Une seule vie. Reste dans la zone et ramasse les bonus !',
};
export function startMatch(r: Room, mode: GameId) {
  begin(mode); room = r; late = 0; takeOrders();
  rep = new Replica({ kind: S.kind, arena: world.arena, height: gridAt, face: S, make, drop, emit });
  phase = ''; victor = 0; toast(HELLO[mode], 3200);
}
/** Étape de la zone déjà annoncée ; machine que suit la caméra une fois éliminé */
let phase = '', victor = 0;
export function endMatch() { rep = null; room = null; }

function make(s: Sight): Fighter {
  const pos = V(s.pos.x, s.pos.y, s.pos.z);
  if (s.team && isVersus()) return makeRival(kindOf(s)!, nameOf(s.id), pos);
  return s.team ? makeFoe(foeTypeOf(s.species), kindOf(s) ?? 'coq', pos, s.yaw) : makeAlly(kindOf(s)!, nameOf(s.id), pos);
}
function drop(f: Fighter) {
  const list: Machine[] = f.team ? foes : allies, i = list.indexOf(f as Machine); if (i < 0) return;
  list.splice(i, 1); removeFoe(f as Machine); if (S.target === f) S.target = null;
}
/** Montre la cible, ou l'ennemi le plus en face, à toute l'équipe */
export function ping() {
  if (S.game !== 'coop' && S.game !== 'equipes' || S.down) return;
  if (!S.target) return toast('Vise d’abord un ennemi', 900);
  room?.send('vu', S.target.id);
}
function emit(e: NetEvent | Shot, _mine: boolean, raw?: Packed) {
  if (e.type === 'kill' && raw && isVersus()) {
    const me = rep!.id, [, prey, by] = raw as [string, number, number]; feed(by === prey ? null : nameOf(by), nameOf(prey), by === me, prey === me);
    if (prey === me) { versus.killer = by === prey ? '' : nameOf(by); victor = by === prey ? 0 : by; }
    else if (prey === victor) victor = by;                   // la caméra passe à qui l'a abattu
  }
  const who = 'who' in e ? e.who : null, name = who && who !== S ? (who as Ally).name : '';
  switch (e.type) {
    case 'shot': if ('v' in e && e.v) world.bullets.push({ p: V(e.at.x, e.at.y, e.at.z), v: V(e.v.x, e.v.y, e.v.z), life: armsOf(e.by).life, dmg: 0, by: e.by }); return world.emit({ type: 'shot', by: e.by, at: e.at });
    case 'wave': toast(e.aces ? `Vague ${e.n} : ${e.aces > 1 ? `${e.aces} as ennemis arrivent` : 'un as ennemi arrive'}` : `Vague ${e.n}`, 2400); return;
    case 'cleared': toast(`Vague ${e.n} repoussée · +${e.points} · réparations`, 2600); [660, 880, 1320].forEach((f, i) => tone(f, 0.4, 0.1, 'sine', i * 0.1)); return;
    case 'down': if (who !== S) { toast(`${name} est à terre ! Reste à côté 3 s pour l’aider`, 2600); tone(440, 0.3, 0.12); tone(330, 0.4, 0.12, 'square', 0.25); } return;
    case 'saved': toast(who === S ? `${e.by === S ? 'Un allié' : (e.by as Ally).name} t’a relevé !` : e.by === S ? `Tu as relevé ${name} !` : `${name} est de retour`, 2000); [523, 784, 1047].forEach((f, i) => tone(f, 0.25, 0.1, 'sine', i * 0.08)); return;
    case 'out': if (who !== S) toast(`${name} est hors combat jusqu’à la fin de la vague`, 2000); return;
    case 'back': if (who === S) toast('De retour au combat !', 1500); return;
    case 'bonus': if (who === S) { toast(BONUS_LOOK[e.kind].got, 1300); [784, 1175].forEach((f, i) => tone(f, 0.18, 0.1, 'sine', i * 0.08)); } return;
    case 'ping': if (e.by.team || !e.who.team) return; versus.pings.set(e.who, T + 6); if (e.by !== S) toast(`${(e.by as Ally).name} : ennemi ici !`, 1300); tone(1200, 0.12, 0.09, 'sine'); tone(1600, 0.16, 0.09, 'sine', 0.1); return;
    default: world.emit(e);
  }
}

/** Avance d'une image. En pause, plus aucune commande ne part : le serveur passe l'oiseau en pilote automatique. */
export function stepMatch(dt: number, inp: Input) {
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
  for (const [f, t] of versus.pings) if (f.dead || T > t) versus.pings.delete(f);
  for (const a of allies) { status(a); a.bird.group.visible = !a.down?.out; if (!a.down?.out) drawFoe(a, dt); if (a.down && !a.down.out) smokeOf(a.pos); }
}
const smokeOf = (p: Fighter['pos']) => { if (Math.random() < 0.4) smoke.spawn(V(p.x, p.y, p.z), rv(3).setY(7), 0x3a3540, 1.4, 1.6, { grow: 2.2, a: 0.6 }); };
function status(a: Ally) {
  const s = rep!.sights.get(a.id); a.away = !!s?.auto; a.name = nameOf(a.id);
  if (isVersus()) { a.away &&= !bots.has(a.id); a.kills = versus.rows.find(r => r.id === a.id)?.kills ?? 0; return; }
  const m = rep!.rows.map(readMate).find(m => m.id === a.id);
  a.down = s?.down ? { bleed: m?.bleed ?? 0, save: m?.save ?? 0, out: s.out } : null; a.kills = m?.kills ?? 0;
}
/** État de la partie, dans le format du mode */
function showGame(r: Replica) {
  const { me } = r;
  if (S.game === 'coop') {
    const g = readCoop(r.game), m = r.rows.map(readMate).find(m => m.id === r.id); S.wave = g.wave; S.score = g.score; S.next = g.next; S.kills = m?.kills ?? 0;
    S.down = me.dead ? { bleed: m?.bleed ?? 0, save: m?.save ?? 0, out: !!r.sight?.out } : null; return;
  }
  versus.rows = r.rows.map(readScore); versus.bonus = r.bonus; const mine = versus.rows.find(s => s.id === r.id);
  S.kills = mine?.kills ?? 0; S.down = me.dead ? { bleed: mine?.back ?? 0, save: 0, out: true } : null;
  if (S.game === 'equipes') { const g = readTeams(r.game); versus.score = r.team ? [g.score[1], g.score[0]] : g.score; versus.left = g.left; return; }
  const g = versus.royale = readRoyale(r.game), now = `${g.phase}${g.closing ? ' ferme' : ''}`;
  if (now !== phase) { if (g.closing) { toast('La zone se referme !', 1800); tone(330, 0.35, 0.12, 'sawtooth'); tone(330, 0.35, 0.12, 'sawtooth', 0.45); } phase = now; }
}
/** En battle royale, un oiseau éliminé regarde la suite depuis celui qui l'a abattu */
const watched = () => S.game === 'coop' ? allies.find(a => !a.down) : S.game === 'royale' ? foes.find(f => f.id === victor) ?? foes[0] : undefined;
function showMe(dt: number, inp: Input) {
  const r = rep!, { me } = r; if (!r.ready) return;
  const before = S.lock; showGame(r);
  // hors combat, la caméra suit un allié encore en vol
  const pose = S.down?.out ? watched() ?? r.shown : r.shown;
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
  else {
    const c = versus.royale?.zone, out = (a: { x: number; z: number; r: number }) => !S.down && Math.hypot(S.pos.x - a.x, S.pos.z - a.z) > a.r, burn = !!c && out(c), off = burn || out(world.arena);
    $('warn').hidden = !off; if (off) $('warn').textContent = burn ? 'Hors de la zone : ta coque s’use, reviens !' : 'Tu quittes la zone de combat';
  }
}

/** Fin de partie : le bilan de l'escadrille */
export function showResult(r: Result) {
  if (!online() || S.mode === 'menu') return;
  S.mode = 'over'; $('pause').hidden = true; stopWind();
  $('menu').textContent = 'Quitter le salon'; if (r.mode !== 'coop') return showBoard(r);
  const best = Math.max(...r.team.map(t => t.kills));
  $('over').querySelector('h1')!.textContent = 'Escadrille abattue';
  $('result').replaceChildren(`Vague ${r.wave} · ${r.score} points · niveau ${SKILLS[r.level as Level].nom.toLowerCase()}`, ...r.team.map(t => {
    const line = document.createElement('span'); line.className = 'tally';
    line.append(Object.assign(document.createElement('b'), { textContent: t.nom + (t.kills === best && best > 0 && r.team.length > 1 ? ' ★' : '') }), `${t.kills} abattu${t.kills > 1 ? 's' : ''}${t.saves ? ` · ${t.saves} sauvetage${t.saves > 1 ? 's' : ''}` : ''}`); return line;
  }));
  showOver(); endMatch();
}
const ordinal = (n: number) => n === 1 ? '1er' : `${n}e`;
/** Bilan du Versus : qui a gagné, et le tableau des éliminations */
function showBoard(r: Exclude<Result, { mode: 'coop' }>) {
  const me = rep?.id ?? 0, mine = r.lines.find(l => l.id === me), title = $('over').querySelector('h1')!, plural = (n: number, w: string) => `${n} ${w}${n > 1 ? 's' : ''}`; let won = false;
  const cell = (tag: string, t: string) => Object.assign(document.createElement(tag), { textContent: t });
  const row = (l: Line, first: string, last: string) => { const e = document.createElement('div'); e.className = `line${l.id === me ? ' me' : ''}${l.human ? '' : ' bot'}`; e.append(cell('i', first), cell('b', l.nom), cell('small', l.human ? '' : 'bot'), cell('span', last)); return e; };
  if (r.mode === 'equipes') {
    const us = mine?.team ?? 0, [a, b] = [r.score[us], r.score[1 - us]]; won = r.winner === us;
    title.textContent = r.winner === null ? 'Égalité' : won ? 'Victoire !' : 'Défaite';
    $('result').textContent = `${a} à ${b} · ${plural(mine?.kills ?? 0, 'éliminé')}, ${plural(mine?.deaths ?? 0, 'chute')} pour toi`;
    $('board').replaceChildren(...[us, 1 - us].map(t => { const box = document.createElement('div'); box.className = t === us ? 'us' : 'them'; box.append(cell('h2', `${t === us ? 'Nous' : 'Eux'} ${r.score[t]}`), ...r.lines.filter(l => l.team === t).sort((x, y) => y.kills - x.kills || x.deaths - y.deaths).map((l, i) => row(l, String(i + 1), `${l.kills} / ${l.deaths}`))); return box; }));
  } else {
    // partie arrêtée faute de joueurs : les bots encore en vol n'ont pas de place
    const n = r.lines.length, place = mine?.place ?? 0; won = place === 1; title.textContent = won ? 'Vainqueur !' : place ? `${ordinal(place)} sur ${n}` : 'Terminé';
    $('result').textContent = `${plural(mine?.kills ?? 0, 'éliminé')} · bots niveau ${SKILLS[r.level as Level].nom.toLowerCase()}`;
    const box = document.createElement('div'); box.className = 'all'; box.append(...[...r.lines].sort((x, y) => (x.place || 0) - (y.place || 0) || y.kills - x.kills).map(l => row(l, l.place ? String(l.place) : '–', plural(l.kills, 'éliminé')))); $('board').replaceChildren(box);
  }
  $('over').classList.toggle('won', won); if (won) [523, 659, 784, 1047].forEach((f, i) => tone(f, i === 3 ? 0.7 : 0.18, 0.12, 'sawtooth', i * 0.14));
  showOver(); endMatch();
}
