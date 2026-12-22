import * as THREE from 'three';
import { D2R } from '../engine/geo';
import { V, clamp, fwd, tmpA, tmpC } from '../engine/math';
import { camera } from '../engine/scene';
import { T } from '../engine/time';
import { ox } from '../engine/view';
import { cam } from '../game/camera';
import { S, foes, missiles } from '../game/state';
import { communes, places, type Spot } from '../game/stroll';

const pv = V();
function project(p: THREE.Vector3) {
  pv.copy(p).applyMatrix4(camera.matrixWorldInverse);
  const behind = pv.z > -0.5, vx = pv.x, vy = pv.y;
  pv.applyMatrix4(camera.projectionMatrix);
  return { x: (pv.x + 1) / 2 * innerWidth, y: (1 - pv.y) / 2 * innerHeight, behind, vx, vy, on: !behind && Math.abs(pv.x) < 0.96 && Math.abs(pv.y) < 0.92 };
}
function line(pts: [number, number][]) { ox.beginPath(); pts.forEach(([x, y], i) => i ? ox.lineTo(x, y) : ox.moveTo(x, y)); ox.stroke(); }
/** Balade : nom et distance des lieux et communes les plus proches */
const above = V();
function drawSpots() {
  const flat = (p: THREE.Vector3) => Math.hypot(p.x - S.pos.x, p.z - S.pos.z);
  const near = (l: Spot[], max: number, n: number) => l.map(s => ({ s, d: flat(s.pos) })).filter(o => o.d < max && o.d > 90).sort((a, b) => a.d - b.d).slice(0, n);
  ox.shadowColor = '#000'; ox.shadowBlur = 4;
  const taken: [number, number, number][] = [];                // étiquettes déjà posées : x, y, demi-largeur
  for (const { s, d } of [...near(places, 5000, 5), ...near(communes, 7000, 4)]) {
    const p = project(above.copy(s.pos).setY(s.kind === 'lieu' ? 95 : 130)); if (!p.on) continue;
    const w = s.nom.length * 3.8 + 6;
    if (taken.some(([x, y, v]) => Math.abs(x - p.x) < v + w && Math.abs(y - p.y) < 36)) continue;
    taken.push([p.x, p.y, w]);
    const c = s.found ? '#cfd8e2' : s.kind === 'lieu' ? '#ffcf5c' : '#8ff0d8', r = s.kind === 'lieu' ? 6 : 4;
    ox.globalAlpha = s.found ? 0.6 : 1; ox.fillStyle = c;
    ox.beginPath(); ox.moveTo(p.x, p.y - r); ox.lineTo(p.x + r, p.y); ox.lineTo(p.x, p.y + r); ox.lineTo(p.x - r, p.y); ox.closePath(); ox.fill();
    ox.font = `700 ${s.kind === 'lieu' ? 13 : 12}px system-ui`; ox.fillText(s.nom, p.x, p.y - r - 18);
    ox.font = '600 11px system-ui'; ox.fillText(d < 1000 ? `${Math.round(d / 10) * 10} m` : `${(d / 1000).toFixed(1).replace('.', ',')} km`, p.x, p.y - r - 5);
  }
  ox.globalAlpha = 1;
}
/** Traits de vitesse du turbo, du bord vers le centre */
function speedLines(W: number, H: number) {
  if (cam.turbo < 0.05) return;
  const R = Math.hypot(W, H) / 2;
  ox.strokeStyle = '#fff'; ox.shadowBlur = 0; ox.lineWidth = 2.2;
  for (let i = 0; i < 64; i++) {
    const seed = Math.sin(i * 78.233) * 43758.5453, u = seed - Math.floor(seed), a = i / 64 * Math.PI * 2 + u;
    const k = (T * (1.6 + u) + u * 7) % 1, r0 = R * (0.5 + k * 0.4), r1 = r0 + R * (0.08 + k * 0.2);
    ox.globalAlpha = cam.turbo * Math.sqrt(k) * 0.7;
    line([[W / 2 + Math.cos(a) * r0, H / 2 + Math.sin(a) * r0], [W / 2 + Math.cos(a) * r1, H / 2 + Math.sin(a) * r1]]);
  }
  ox.globalAlpha = 1;
}
export function drawOverlay() {
  const W = innerWidth, H = innerHeight;
  ox.clearRect(0, 0, W, H);
  if (S.mode !== 'play' && S.mode !== 'pause') return;
  speedLines(W, H);
  // réticule, masqué pendant les figures où le nez quitte l'horizon
  const r = project(tmpC.copy(S.pos).addScaledVector(fwd(S.yaw, S.pitch, tmpA), 220));
  if (S.game === 'survie' && !r.behind && !(S.move && !S.move.side)) {
    ox.strokeStyle = 'rgba(255,255,255,.95)'; ox.lineWidth = 2; ox.shadowColor = '#000'; ox.shadowBlur = 3;
    ox.beginPath(); ox.arc(r.x, r.y, 13, 0, 7); ox.stroke();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) line([[r.x + dx * 17, r.y + dy * 17], [r.x + dx * 26, r.y + dy * 26]]);
    ox.fillStyle = '#fff'; ox.fillRect(r.x - 1.5, r.y - 1.5, 3, 3);
  }
  const focal = H / 2 / Math.tan(camera.fov * D2R / 2);
  ox.font = '600 12px system-ui'; ox.textAlign = 'center';
  if (S.game === 'balade') drawSpots();
  for (const f of foes) {
    const p = project(f.pos), dist = f.pos.distanceTo(S.pos), sel = f === S.target;
    if (p.on) {
      const s = clamp(f.radius * focal / Math.max(1, p.behind ? 1 : camera.position.distanceTo(f.pos)), 13, 80);
      ox.strokeStyle = f.hit > 0 ? '#fff' : sel && S.lock >= 1 ? '#ff3b2f' : '#ff8a5c'; ox.lineWidth = sel ? 2.5 : 1.6; ox.shadowBlur = 2;
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) line([[p.x + a * s, p.y + b * s * 0.55], [p.x + a * s, p.y + b * s], [p.x + a * s * 0.55, p.y + b * s]]);
      ox.fillStyle = 'rgba(0,0,0,.55)'; ox.fillRect(p.x - s, p.y - s - 9, s * 2, 4);
      ox.fillStyle = '#ff5a43'; ox.fillRect(p.x - s, p.y - s - 9, s * 2 * Math.max(0, f.hp / f.max), 4);
      ox.fillStyle = '#fff'; ox.fillText(`${Math.round(dist)} m`, p.x, p.y + s + 14);
      if (sel) {
        if (S.lock >= 1) {
          line([[p.x, p.y - s - 4], [p.x + s + 4, p.y], [p.x, p.y + s + 4], [p.x - s - 4, p.y], [p.x, p.y - s - 4]]);
          ox.fillStyle = '#ff5a43'; ox.fillText('VERROUILLÉ', p.x, p.y - s - 16);
        } else { ox.beginPath(); ox.arc(p.x, p.y, s + 7, -Math.PI / 2, -Math.PI / 2 + S.lock * Math.PI * 2); ox.stroke(); }
        if (f.type === 'boss') { ox.fillStyle = '#ffd27a'; ox.fillText(f.name, p.x, p.y + s + 28); }
      }
    } else {
      const a = Math.atan2(-p.vy, p.vx), rx = W * 0.4, ry = H * 0.36, x = W / 2 + Math.cos(a) * rx, y = H / 2 + Math.sin(a) * ry;
      ox.save(); ox.translate(x, y); ox.rotate(a); ox.fillStyle = sel ? '#ff3b2f' : '#ff8a5c'; ox.shadowBlur = 3;
      ox.beginPath(); ox.moveTo(12, 0); ox.lineTo(-7, -9); ox.lineTo(-3, 0); ox.lineTo(-7, 9); ox.closePath(); ox.fill(); ox.restore();
    }
  }
  let incoming = false;
  for (const m of missiles) if (!m.mine && m.target === 'player') {
    incoming = true;
    const p = project(m.mesh.position);
    if (p.on) { ox.strokeStyle = '#ffd200'; ox.lineWidth = 2; ox.beginPath(); ox.arc(p.x, p.y, 15, 0, 7); ox.stroke(); }
  }
  ox.shadowBlur = 0;
  if (incoming && T % 0.4 < 0.25) { ox.fillStyle = '#ffd200'; ox.font = '800 20px system-ui'; ox.fillText('⚠ MISSILE ⚠', W / 2, H * 0.68); }
  if (S.hurt > 0.01 || S.hp < S.spec.hp * 0.25) {
    const a = Math.max(S.hurt * 0.6, S.hp < S.spec.hp * 0.25 ? 0.18 + 0.1 * Math.sin(T * 6) : 0);
    const g = ox.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.65);
    g.addColorStop(0, 'rgba(220,30,20,0)'); g.addColorStop(1, `rgba(220,30,20,${a})`);
    ox.fillStyle = g; ox.fillRect(0, 0, W, H);
  }
}
