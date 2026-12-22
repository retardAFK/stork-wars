import { dummy } from '../birds/factory';
import { dust, explode, fire, smoke } from '../effects/particles';
import { pushTrail } from '../effects/trails';
import { heightAt } from '../engine/heights';
import { V, Z, rv, segmentHit, tmpA, tmpB } from '../engine/math';
import { hurt } from './battle';
import { damageFoe } from './foes';
import { foeBolts, myBolts, removeMissile } from './shots';
import { S, bullets, decoys, foes, missiles } from './state';

const prev = V();
export function updateShots(dt: number) {
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i]; prev.copy(b.p); b.p.addScaledVector(b.v, dt); b.life -= dt;
    let gone = b.life <= 0;
    const h = heightAt(b.p.x, b.p.z);
    if (!gone && ((h !== null && b.p.y < h - 1) || b.p.y < -10)) { dust(b.p); gone = true; }
    if (!gone && b.mine) for (const f of foes) if (segmentHit(prev, b.p, f.pos, f.radius + 0.8)) { damageFoe(f, b.dmg, b.p); gone = true; break; }
    if (!gone && !b.mine && S.mode === 'play' && segmentHit(prev, b.p, S.pos, S.spec.radius)) { hurt(b.dmg); gone = true; }
    if (gone) bullets.splice(i, 1);
  }
  let a = 0, e = 0;
  for (const b of bullets) {
    const m = b.mine ? myBolts : foeBolts, i = b.mine ? a : e;
    if (i >= m.instanceMatrix.count) continue;
    dummy.position.copy(b.p); dummy.quaternion.setFromUnitVectors(Z, tmpA.copy(b.v).normalize()); dummy.scale.setScalar(1); dummy.updateMatrix();
    m.setMatrixAt(i, dummy.matrix); b.mine ? a++ : e++;
  }
  myBolts.count = a; foeBolts.count = e; myBolts.instanceMatrix.needsUpdate = foeBolts.instanceMatrix.needsUpdate = true;

  for (let i = missiles.length - 1; i >= 0; i--) {
    const m = missiles[i], p = m.mesh.position; m.life -= dt;
    let target = m.target;
    if (target && target !== 'player' && 'dead' in target && target.dead) target = m.target = null;
    const goal = target === 'player' ? (S.mode === 'play' ? S.pos : null) : target ? ('pos' in target ? target.pos : target.p) : null;
    const speed = Math.min(m.v.length() + (m.mine ? 160 : 60) * dt, m.mine ? 190 : 82);
    const dir = tmpA.copy(m.v).normalize();
    if (goal) {
      const want = tmpB.copy(goal).sub(p).normalize(), ang = dir.angleTo(want), max = (m.mine ? 3.6 : 1.15) * dt;
      if (ang > 0.001) dir.lerp(want, Math.min(1, max / ang)).normalize();
    }
    m.v.copy(dir).multiplyScalar(speed); prev.copy(p); p.addScaledVector(m.v, dt);
    m.mesh.quaternion.setFromUnitVectors(Z, dir);
    smoke.spawn(prev, rv(2), m.mine ? 0xd8d4cc : 0x6a4a46, 1.1, 0.8, { grow: 2.5, a: 0.55 });
    pushTrail(m.trail, p, 0.9);
    fire.spawn(prev, V(), m.mine ? 0xffb04a : 0xff4020, 1.7, 0.12);
    let boomAt = null;
    const h = heightAt(p.x, p.z);
    if (m.life <= 0 || (h !== null && p.y < h - 1) || p.y < -10) boomAt = p;
    else if (m.mine) { for (const f of foes) if (segmentHit(prev, p, f.pos, f.radius + 3)) { boomAt = p; damageFoe(f, m.dmg, p); break; } }
    else if (target === 'player' && S.mode === 'play' && segmentHit(prev, p, S.pos, S.spec.radius + 2.5)) { boomAt = p; hurt(m.dmg); }
    else if (target && target !== 'player' && 'p' in target && segmentHit(prev, p, target.p, 7)) boomAt = p;
    if (boomAt) { explode(boomAt.clone(), 0.55); removeMissile(i); }
  }
  for (let i = decoys.length - 1; i >= 0; i--) { const d = decoys[i]; d.life -= dt; d.p.addScaledVector(d.v, dt); if (d.life <= 0) decoys.splice(i, 1); }
}
