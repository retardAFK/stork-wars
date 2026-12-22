import { BIRDS, FOES, SKILLS, enemyStart, foeSpec, hidden, newBrain, newFighter, waveSkill, type BirdKind, type Fighter, type FoeType } from '@stork-wars/shared';
import * as THREE from 'three';
import { animateBird, disposeBird, makeBird, wingTip } from '../birds/factory';
import { withModel, type Species } from '../birds/models';
import { glowSprite } from '../effects/glow';
import { damageSmoke, explode } from '../effects/particles';
import { endTrail, newTrail, pushTrail } from '../effects/trails';
import { V, clamp, tmpA } from '../engine/math';
import { scene } from '../engine/scene';
import { movePuffs } from './flight';
import { rumble } from './pad';
import { newShield, spinShield } from './player';
import { S, allies, foes, isVersus, online, world, type Ally, type Foe, type Machine } from './state';
import { toast } from '../ui/toast';

// Chargés d'avance : un ennemi ne doit jamais arriver invisible
for (const kind of ['corbeau', 'vautour'] as const) withModel(kind, () => {});

export function spawnFoe(type: FoeType) {
  const others = (Object.keys(BIRDS) as BirdKind[]).filter(k => k !== S.kind);
  const ace = others[(Math.floor(S.wave / 3) + foes.filter(f => f.type === 'boss').length) % others.length], p = enemyStart(world, S);
  const f = makeFoe(type, ace, V(p.x, p.y, p.z), Math.atan2(S.pos.x - p.x, p.z - S.pos.z)); f.brain = newBrain(waveSkill(SKILLS[S.level], S.wave));
  world.fighters.push(f); return f;
}
/** Met un ennemi en scène */
export function makeFoe(type: FoeType, ace: BirdKind, pos: THREE.Vector3, yaw: number): Foe {
  const boss = type === 'boss', spec = foeSpec(type, ace), { scale, pts } = FOES[type], kind: Species = boss ? ace : type as 'corbeau' | 'vautour';
  const f: Foe = Object.assign(newFighter(spec, boss ? ace : null, 1, pos, yaw), dress(kind, scale, spec.nom, boss ? 0xff5a3c : null, boss), { type, pts, pos, vel: V() });
  const eye = f.eye = glowSprite(0xff3322, 1); eye.material.sizeAttenuation = false; eye.material.depthTest = false;
  eye.scale.setScalar(0.014 / scale); f.bird.group.add(eye); f.bird.group.position.copy(pos);
  foes.push(f); return f;
}
/** Met en scène un adversaire du Versus : même oiseau que les joueurs, en livrée sombre pour ne pas le confondre avec un allié */
export function makeRival(kind: BirdKind, name: string, pos: THREE.Vector3): Foe {
  const f: Foe = Object.assign(newFighter(BIRDS[kind], kind, 1, pos), dress(kind, 2.1, name, 0xff5a3c, true), { type: 'rival' as const, pts: 0, pos, vel: V() });
  const eye = f.eye = glowSprite(0xff3322, 1); eye.material.sizeAttenuation = false; eye.material.depthTest = false; eye.scale.setScalar(0.014 / f.scale); f.bird.group.add(eye);
  f.bird.group.position.copy(pos); foes.push(f); return f;
}
/** Met un allié en scène */
export function makeAlly(kind: BirdKind, name: string, pos: THREE.Vector3): Ally {
  const f: Ally = Object.assign(newFighter(BIRDS[kind], kind, 0, pos), dress(kind, 1.9, name, 0x57c7ff), { pos, vel: V(), down: null, away: false, kills: 0 });
  f.bird.group.position.copy(pos); allies.push(f); return f;
}
function dress(kind: Species, scale: number, name: string, trail: number | null, ace = false) {
  const bird = makeBird(kind, ace); bird.group.scale.setScalar(scale); scene.add(bird.group);
  return { bird, name, scale, hit: 0, eye: null as Machine['eye'], shield: null as Machine['shield'], trails: trail === null ? [] : [0, 1].map(() => newTrail(trail, 0.1, 0.8)) };
}
/** Retire une machine de la scène */
export function removeFoe(f: Machine) {
  f.trails.forEach(endTrail); disposeBird(f.bird);
  if (f.shield) { scene.remove(f.shield); f.shield.geometry.dispose(); (f.shield.material as THREE.Material).dispose(); }
}
export function killFoe(f: Foe, by: Fighter = S) {
  explode(f.pos, f.scale / 2.4, ['BOUM !', 'KRAK !', 'PAF !'][f.type === 'boss' || f.type === 'rival' ? 0 : Math.floor(Math.random() * 3)]);
  removeFoe(f);
  foes.splice(foes.indexOf(f), 1);
  if (S.target === f) { S.target = null; S.lock = 0; }
  if (S.dead && !online()) return;
  if (online()) { if (by === S) { rumble(0.5, 160); toast(isVersus() ? `${f.name} abattu !` : `${f.name} abattu  +${f.pts}`, 1200); } return; }   // les points de l'équipe viennent du serveur
  rumble(0.5, 160); S.score += f.pts; S.kills++;
  toast(`${f.name} abattu  +${f.pts}`, 1200);
}
export function drawFoe(f: Machine, dt: number) {
  const dist = f.pos.distanceTo(S.pos), gone = hidden(f), run = f.boost || !!f.dash;
  f.hit -= dt; movePuffs(f);
  if (f.eye) f.eye.material.opacity = gone ? 0 : 0.7 * clamp((dist - 60) / 160, 0, 1);   // repère au loin, éteint de près
  f.bird.toon.setFlash(f.hit > 0.08 ? 0.75 : 0);
  if (f.kind === 'chouette') { f.bird.toon.setOpacity(gone ? 0.12 : 1); for (const j of f.bird.jets) j.visible = !gone; }
  if (f.kind === 'cigogne' && (f.spOn > 0 || f.shield)) spinShield(f.shield ??= newShield(f.team ? 0xff5a3c : 0x57c7ff, f.team ? 7.5 : 5), f, dt);
  f.bird.group.position.copy(f.pos);
  f.bird.group.rotation.set(f.pitch, -f.yaw, f.roll);
  animateBird(f.bird, dt, f.pitch > -0.1 ? 0.8 : 0.3, f.dash ? 1 : f.move ? 0.7 : clamp(-f.pitch * 1.5, 0, 0.8), run);
  if (!gone) damageSmoke(f.pos, f.vel, 1 - f.hp / f.max, f.scale / 2);
  if (f.trails.length) { f.bird.group.updateMatrixWorld(); f.trails.forEach((t, i) => pushTrail(t, wingTip(f.bird, i as 0 | 1, tmpA), gone ? 0 : 0.5)); }
}
