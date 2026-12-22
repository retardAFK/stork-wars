import { ARENA_R, BIRDS, FOES, TURBO, type BirdKind, type FoeType } from '@stork-wars/shared';
import * as THREE from 'three';
import { animateBird, makeBird, wingTip, type Bird } from '../birds/factory';
import { type PaletteName } from '../birds/palette';
import { burst, clang, tone } from '../effects/audio';
import { glowSprite } from '../effects/glow';
import { damageSmoke, explode, fire, sparks } from '../effects/particles';
import { endTrail, newTrail, pushTrail } from '../effects/trails';
import { heightAt } from '../engine/heights';
import { V, angleDiff, clamp, damp, fwd, rv, tmpA, tmpB, tmpC } from '../engine/math';
import { scene } from '../engine/scene';
import { device, hint } from './bindings';
import { rumble } from './pad';
import { launch, shoot } from './shots';
import { S, foes, stealth, type Foe } from './state';
import { toast } from '../ui/toast';

export function spawnFoe(type: FoeType) {
  const base = FOES[type], k = S.wave - 1;
  const def = { ...base, hp: base.hp * (1 + 0.07 * k), dmg: base.dmg * (1 + 0.09 * k), cd: base.cd * Math.max(0.5, 1 - 0.05 * k) };
  let kind: BirdKind = 'faucon', pal: PaletteName = 'corbeau';
  if (type === 'vautour') { kind = 'chouette'; pal = 'vautour'; }
  if (type === 'boss') { const others = (Object.keys(BIRDS) as BirdKind[]).filter(k => k !== S.kind); kind = others[Math.floor(S.wave / 3) % others.length]; pal = 'rouge'; }
  const bird = makeBird(kind, pal); bird.group.scale.setScalar(def.scale); scene.add(bird.group);
  const eye = glowSprite(0xff3322, 1); eye.material.sizeAttenuation = false; eye.scale.setScalar(0.022); eye.material.depthTest = false; eye.material.opacity = 0.75;
  eye.scale.setScalar(0.022 / def.scale); bird.group.add(eye);
  const a = S.yaw + (Math.random() - 0.5) * 2.2, d = 420 + Math.random() * 260;
  const pos = V(S.pos.x + Math.sin(a) * d, Math.max(70, S.pos.y + Math.random() * 90 - 25), S.pos.z - Math.cos(a) * d);
  const off = V(pos.x - S.arena.x, 0, pos.z - S.arena.z);
  if (off.length() > ARENA_R) { off.setLength(ARENA_R); pos.x = S.arena.x + off.x; pos.z = S.arena.z + off.z; }
  const f: Foe = { type, def, bird, pos, vel: V(), yaw: Math.atan2(S.pos.x - pos.x, -(S.pos.z - pos.z)), pitch: 0, roll: 0, hp: def.hp, max: def.hp, speed: def.speed,
    state: 'attack', stT: 0, goal: V(), cd: 1.5 + Math.random() * 2, burst: 0, shotT: 0, mcd: def.missile ? 4 + Math.random() * 4 : 0, radius: def.scale * 1.55,
    name: type === 'boss' ? `${BIRDS[kind].nom} rouge` : def.nom, hit: 0, dead: false, trails: type === 'boss' ? [0, 1].map(() => newTrail(0xff5a3c, 0.1, 0.8)) : [],
    flank: V((Math.random() - 0.5) * 140, (Math.random() - 0.3) * 50, (Math.random() - 0.5) * 140) };
  bird.group.position.copy(pos);
  foes.push(f); return f;
}
/** Retire un ennemi de la scène */
export function removeFoe(f: Foe) { f.trails.forEach(endTrail); disposeBird(f.bird); }
function disposeBird(b: Bird) {
  scene.remove(b.group);
  b.group.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose(); if (o instanceof THREE.Sprite) o.material.dispose(); });
}
function killFoe(f: Foe) {
  if (f.dead) return; f.dead = true;
  explode(f.pos, f.def.scale / 2.4);
  for (let i = 0; i < 14; i++) fire.spawn(f.pos, rv(45), 0xc8d0dc, 1.3, 1 + Math.random(), { drag: 0.8, g: 14, a: 0.9 });
  removeFoe(f);
  foes.splice(foes.indexOf(f), 1);
  rumble(0.5, 160);
  S.score += f.def.pts; S.turbo.charge = Math.min(TURBO.max, S.turbo.charge + TURBO.kill);
  if (S.target === f) { S.target = null; S.lock = 0; }
  toast(`${f.name} abattu  +${f.def.pts}`, 1200);
}
export function damageFoe(f: Foe, dmg: number, at: THREE.Vector3) {
  if (f.dead) return;
  f.hp -= dmg; f.hit = 0.15; sparks(at, 8); clang();
  if (f.hp <= 0) return killFoe(f);
  if (f.state === 'attack' && Math.random() < 0.12) { f.state = 'break'; f.stT = 0; }
}

function steer(f: Foe, goal: THREE.Vector3, dt: number, speed: number) {
  const dx = goal.x - f.pos.x, dy = goal.y - f.pos.y, dz = goal.z - f.pos.z;
  const wantYaw = Math.atan2(dx, -dz), wantPitch = clamp(Math.atan2(dy, Math.hypot(dx, dz)), -0.55, 0.55);
  const d = clamp(angleDiff(wantYaw, f.yaw), -f.def.turn * dt, f.def.turn * dt);
  f.yaw += d; f.roll = damp(f.roll, -d / dt * 0.45, 4, dt);
  f.pitch = damp(f.pitch, wantPitch, 2.5, dt);
  f.speed = damp(f.speed, speed, 1.2, dt);
}
export function updateFoe(f: Foe, dt: number) {
  const def = f.def, toP = tmpA.copy(S.pos).sub(f.pos), dist = toP.length();
  f.stT += dt; f.hit -= dt;
  const hidden = stealth();
  if (hidden && f.state === 'attack') { f.state = 'search'; f.stT = 0; f.goal.copy(S.pos).add(rv(350)); }
  if (!hidden && f.state === 'search') f.state = 'attack';
  if (f.state === 'attack') {
    if (dist < 55) { f.state = 'break'; f.stT = 0; }
    f.goal.copy(S.pos).addScaledVector(S.vel, clamp(dist / 150, 0, 1.2)).addScaledVector(f.flank, clamp((dist - 90) / 260, 0, 1));
  }
  if (f.state === 'break' || f.state === 'search') {
    if (f.stT < dt * 1.5) { f.goal.copy(S.pos).add(tmpB.set(Math.random() - 0.5, 0, Math.random() - 0.5).setLength(230)); f.goal.y = S.pos.y + 30 + Math.random() * 70; }
    if (f.stT > 3.4) { f.state = hidden ? 'search' : 'attack'; f.stT = 0; }
  }
  // rester dans la zone de combat
  if (Math.hypot(f.pos.x - S.arena.x, f.pos.z - S.arena.z) > ARENA_R + 150) f.goal.set(S.arena.x, f.goal.y, S.arena.z);
  const ground = heightAt(f.pos.x, f.pos.z), ahead = heightAt(f.pos.x + Math.sin(f.yaw) * f.speed, f.pos.z - Math.cos(f.yaw) * f.speed);
  const floor = Math.max(ground ?? 25, ahead ?? 25) + 22;
  f.goal.y = Math.max(f.goal.y, floor + 8);
  steer(f, f.goal, dt, f.state === 'break' ? def.speed * 1.2 : dist > 500 ? def.speed * 1.35 : def.speed);
  fwd(f.yaw, f.pitch, f.vel).multiplyScalar(f.speed);
  f.pos.addScaledVector(f.vel, dt);
  if (f.pos.y < floor) f.pos.y += Math.min(floor - f.pos.y, 40 * dt);
  for (const o of foes) if (o !== f) { const s = tmpB.copy(f.pos).sub(o.pos), l = s.length(); if (l < 18 && l > 0.01) f.pos.addScaledVector(s, (18 - l) / l * dt * 2); }

  // tir
  f.cd -= dt; f.mcd -= dt; f.shotT -= dt;
  if (!hidden && f.state === 'attack' && dist < 420) {
    const dir = fwd(f.yaw, f.pitch, tmpB), aim = tmpC.copy(toP).normalize(), ang = dir.angleTo(aim);
    if (f.cd <= 0 && f.burst <= 0 && ang < 0.4) { f.burst = def.burst; f.cd = def.cd + Math.random(); }
    if (def.missile && f.mcd <= 0 && ang < 0.45 && dist > 110) {
      f.mcd = def.missile + Math.random() * 3; launch(f.pos, aim, 'player', false, 18 + S.wave);
      toast(device === 'touch' ? 'Missile ennemi !' : `Missile ennemi ! Leurres : ${hint('decoy')}`, 1300); tone(880, 0.12, 0.12); tone(880, 0.12, 0.12, 'square', 0.18);
    }
  }
  if (f.burst > 0 && f.shotT <= 0 && !hidden) {
    f.burst--; f.shotT = 1 / def.rate;
    const lead = tmpC.copy(S.pos).addScaledVector(S.vel, dist / 200 * 0.85).sub(f.pos).normalize();
    const dir = fwd(f.yaw, f.pitch, tmpB);
    if (dir.angleTo(lead) < 0.45) { lead.add(rv(0.03)).normalize(); shoot(f.pos.clone().addScaledVector(dir, f.radius), lead, 200, def.dmg, false); burst(500, 0.1, 30 / Math.max(60, dist) * 0.5); }
  }
  f.bird.group.position.copy(f.pos);
  f.bird.group.rotation.set(f.pitch, -f.yaw, f.roll);
  animateBird(f.bird, dt, f.pitch > -0.1 ? 0.8 : 0.3, clamp(-f.pitch * 1.5, 0, 0.8), f.state === 'break');
  damageSmoke(f.pos, f.vel, 1 - f.hp / f.max, def.scale / 2);
  if (f.trails.length) { f.bird.group.updateMatrixWorld(); f.trails.forEach((t, i) => pushTrail(t, wingTip(f.bird, i as 0 | 1, tmpA), 0.5)); }
}
