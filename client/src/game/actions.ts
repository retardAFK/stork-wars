import { burst, tone } from '../effects/audio';
import { fire } from '../effects/particles';
import { V, fwd, rv, tmpB, tmpC } from '../engine/math';
import { launch, shoot } from './shots';
import { rumble } from './pad';
import { aimCone } from './targeting';
import { S, decoys, missiles, type Decoy } from './state';
import { toast } from '../ui/toast';

export function fireGuns() {
  const spec = S.spec, f = fwd(S.yaw, S.pitch), t = S.target;
  let dir = f;
  if (t) {
    const d = t.pos.distanceTo(S.pos), aim = tmpC.copy(t.pos).addScaledVector(t.vel, d / 320).sub(S.pos).normalize();
    if (f.angleTo(aim) < aimCone()) dir = aim.clone();
  }
  S.side = -S.side;
  const right = tmpB.set(Math.cos(S.yaw), 0, Math.sin(S.yaw));
  const from = S.pos.clone().addScaledVector(right, S.side * 2.1).addScaledVector(f, 1.5);
  // convergence des deux ailes vers le point visé
  const point = S.pos.clone().addScaledVector(dir, t ? t.pos.distanceTo(S.pos) : 220);
  shoot(from, point.sub(from).normalize().add(rv(0.012)).normalize(), 320 + S.speed, spec.gunDmg, true);
  fire.spawn(from, V(), 0xffe6a0, 1.6, 0.07);
  burst(2400, 0.06, 0.16);
}
export function fireMissile() {
  if (S.mode !== 'play') return;
  if (S.missiles <= 0) return toast('Plus de missiles : recharge en cours', 900);
  const n = Math.min(S.spec.salvo, S.missiles), t = S.lock >= 1 ? S.target : null;
  const right = V(Math.cos(S.yaw), 0, Math.sin(S.yaw));
  for (let i = 0; i < n; i++) {
    const s = n === 1 ? 0 : i ? 1 : -1;
    launch(S.pos.clone().addScaledVector(right, s * 2), fwd(S.yaw, S.pitch).addScaledVector(right, s * 0.18).normalize(), t, true, 42);
  }
  S.missiles -= n; rumble(0.35, 90);
}
export function dropDecoys() {
  if (S.mode !== 'play' || S.decoys <= 0) return;
  S.decoys--;
  const back = fwd(S.yaw, S.pitch).multiplyScalar(-1);
  const d: Decoy = { p: S.pos.clone().addScaledVector(back, 8), v: back.clone().multiplyScalar(14), life: 4 };
  d.v.y -= 6; decoys.push(d);
  for (let i = 0; i < 90; i++) fire.spawn(d.p, rv(26).addScaledVector(back, 12), i % 3 ? 0xcfe8ff : 0xffffff, 0.9, 1.2 + Math.random() * 2, { drag: 1.6, g: 3 });
  for (const m of missiles) if (!m.mine && m.mesh.position.distanceTo(S.pos) < 320) m.target = d;
  burst(3200, 0.35, 0.3);
}
export function special() {
  if (S.mode !== 'play' || S.spCd > 0) return;
  const spec = S.spec;
  if (S.kind === 'faucon') {
    if (S.move) return;
    const t = S.target;
    if (!t || t.pos.distanceTo(S.pos) > 320) return toast('Serres : vise une cible à moins de 320 m', 1400);
    S.dash = { target: t, t: 0 }; tone(500, 0.5, 0.15, 'sawtooth', 0, 1600);
  }
  S.spOn = spec.dur; S.spCd = spec.cd;
  if (S.kind === 'cigogne') { tone(220, 0.6, 0.18, 'triangle', 0, 440); toast('Blindage activé', 1200); }
  if (S.kind === 'chouette') { tone(900, 0.7, 0.12, 'sine', 0, 180); toast('Éclipse : tu as disparu des radars', 1600); for (const m of missiles) if (!m.mine) m.target = null; }
}
