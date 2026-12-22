import { BIRDS, FOES, SKILLS, enemyStart, foeSpec, hidden, newBrain, newFighter, waveSkill, type BirdKind, type FoeType } from '@stork-wars/shared';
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
import { S, foes, world, type Foe } from './state';
import { toast } from '../ui/toast';

// Chargés d'avance : un ennemi ne doit jamais arriver invisible
for (const kind of ['corbeau', 'vautour'] as const) withModel(kind, () => {});

export function spawnFoe(type: FoeType) {
  const others = (Object.keys(BIRDS) as BirdKind[]).filter(k => k !== S.kind), boss = type === 'boss';
  const ace = others[(Math.floor(S.wave / 3) + foes.filter(f => f.type === 'boss').length) % others.length];
  const spec = foeSpec(type, ace), { scale, pts } = FOES[type], kind: Species = boss ? ace : type as 'corbeau' | 'vautour';
  const bird = makeBird(kind, boss); bird.group.scale.setScalar(scale); scene.add(bird.group);
  const eye = glowSprite(0xff3322, 1); eye.material.sizeAttenuation = false; eye.material.depthTest = false;
  eye.scale.setScalar(0.014 / scale); bird.group.add(eye);
  const p = enemyStart(world, S), pos = V(p.x, p.y, p.z);
  const f: Foe = Object.assign(newFighter(spec, boss ? ace : null, 1, pos, Math.atan2(S.pos.x - p.x, p.z - S.pos.z)), {
    type, bird, name: spec.nom, scale, pts, pos, vel: V(), eye, hit: 0, shield: null, trails: boss ? [0, 1].map(() => newTrail(0xff5a3c, 0.1, 0.8)) : [],
    brain: newBrain(waveSkill(SKILLS[S.level], S.wave)),
  });
  bird.group.position.copy(pos);
  foes.push(f); world.fighters.push(f); return f;
}
/** Retire un ennemi de la scène */
export function removeFoe(f: Foe) {
  f.trails.forEach(endTrail); disposeBird(f.bird);
  if (f.shield) { scene.remove(f.shield); f.shield.geometry.dispose(); (f.shield.material as { dispose(): void } & typeof f.eye.material).dispose(); }
}
export function killFoe(f: Foe) {
  explode(f.pos, f.scale / 2.4, ['BOUM !', 'KRAK !', 'PAF !'][f.type === 'boss' ? 0 : Math.floor(Math.random() * 3)]);
  removeFoe(f);
  foes.splice(foes.indexOf(f), 1);
  if (S.target === f) { S.target = null; S.lock = 0; }
  if (S.dead) return;
  rumble(0.5, 160); S.score += f.pts; S.kills++;
  toast(`${f.name} abattu  +${f.pts}`, 1200);
}
export function drawFoe(f: Foe, dt: number) {
  const dist = f.pos.distanceTo(S.pos), gone = hidden(f), run = f.boost || !!f.dash;
  f.hit -= dt; movePuffs(f);
  f.eye.material.opacity = gone ? 0 : 0.7 * clamp((dist - 60) / 160, 0, 1);   // repère au loin, éteint de près
  f.bird.toon.setFlash(f.hit > 0.08 ? 0.75 : 0);
  if (f.kind === 'chouette') { f.bird.toon.setOpacity(gone ? 0.12 : 1); for (const j of f.bird.jets) j.visible = !gone; }
  if (f.kind === 'cigogne' && (f.spOn > 0 || f.shield)) spinShield(f.shield ??= newShield(0xff5a3c, 7.5), f, dt);
  f.bird.group.position.copy(f.pos);
  f.bird.group.rotation.set(f.pitch, -f.yaw, f.roll);
  animateBird(f.bird, dt, f.pitch > -0.1 ? 0.8 : 0.3, f.dash ? 1 : f.move ? 0.7 : clamp(-f.pitch * 1.5, 0, 0.8), run);
  if (!gone) damageSmoke(f.pos, f.vel, 1 - f.hp / f.max, f.scale / 2);
  if (f.trails.length) { f.bird.group.updateMatrixWorld(); f.trails.forEach((t, i) => pushTrail(t, wingTip(f.bird, i as 0 | 1, tmpA), gone ? 0 : 0.5)); }
}
