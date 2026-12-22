// Radar « astrolabe » : cadran de laiton, anneaux qui tournent, cap vers le haut
import * as THREE from 'three';
import { D2R, toGeo } from '../engine/geo';
import { T } from '../engine/time';
import { communes, places } from '../game/stroll';
import { S, foes, missiles, stealth } from '../game/state';
import { $ } from './dom';
import { ignTile, mx, my } from './plan';

const W = 220, C = W / 2, R = 86, Z = 15, K = 0.5;             // R : rayon utile, environ 540 m
const el = $<HTMLCanvasElement>('radar'), D = Math.min(2, devicePixelRatio);
el.width = el.height = W * D;
const g = el.getContext('2d')!; g.scale(D, D);

function dial(make: (c: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas'); c.width = c.height = W * D;
  const x = c.getContext('2d')!; x.scale(D, D); x.translate(C, C); make(x); return c;
}
const brass = (c: CanvasRenderingContext2D) => {
  const m = c.createConicGradient(0.6, 0, 0);
  ['#6d4a1c', '#e9c77a', '#8a6227', '#f6e0a0', '#7b5520', '#d9b05c', '#6d4a1c'].forEach((h, i, l) => m.addColorStop(i / (l.length - 1), h)); return m;
};
// Lunette fixe
const bezel = dial(c => {
  c.lineWidth = 6; c.strokeStyle = brass(c); c.beginPath(); c.arc(0, 0, C - 3.5, 0, 7); c.stroke();
  c.lineWidth = 1; c.strokeStyle = '#2a1b08'; for (const r of [C - 7, R]) { c.beginPath(); c.arc(0, 0, r, 0, 7); c.stroke(); }
});
// Rose des vents, tourne avec le cap
const compass = dial(c => {
  c.lineWidth = C - 7 - R; c.strokeStyle = '#1d2a35'; c.beginPath(); c.arc(0, 0, (C - 7 + R) / 2, 0, 7); c.stroke();
  for (let i = 0; i < 72; i++) {
    const a = i * Math.PI / 36, big = i % 6 === 0; if (i % 18 === 0) continue;
    c.strokeStyle = big ? '#f3d995' : '#a98548'; c.lineWidth = big ? 1.6 : 0.8;
    c.beginPath(); c.moveTo(Math.sin(a) * (R + 2), -Math.cos(a) * (R + 2)); c.lineTo(Math.sin(a) * (R + (big ? 11 : 6)), -Math.cos(a) * (R + (big ? 11 : 6))); c.stroke();
  }
  c.font = '800 14px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  ['N', 'E', 'S', 'O'].forEach((n, i) => { c.save(); c.rotate(i * Math.PI / 2); c.fillStyle = i ? '#f3d995' : '#ff8a5c'; c.fillText(n, 0, -(R + 9)); c.restore(); });
});
// Écliptique décentrée, comme l'araignée d'un astrolabe
const spider = dial(c => {
  c.strokeStyle = brass(c); c.lineWidth = 2; c.globalAlpha = 0.55;
  c.beginPath(); c.arc(0, -22, R - 24, 0, 7); c.stroke();
  c.lineWidth = 1; c.beginPath(); c.arc(0, 0, R * 0.5, 0, 7); c.stroke();
  for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, r = R - 24; c.beginPath(); c.moveTo(Math.sin(a) * (r - 4), -22 - Math.cos(a) * (r - 4)); c.lineTo(Math.sin(a) * r, -22 - Math.cos(a) * r); c.stroke(); }
});
function turn(img: HTMLCanvasElement, a: number) { g.save(); g.translate(C, C); g.rotate(a); g.drawImage(img, -C, -C, W, W); g.restore(); }

export function drawRadar() {
  const n = 2 ** Z * 256, geo = toGeo(S.pos), cx = mx(geo.lon) * n, cy = my(geo.lat) * n;
  const mpp = 156543.03 * Math.cos(geo.lat * D2R) / 2 ** Z, reach = R / K * 1.42;
  g.clearRect(0, 0, W, W); g.save();
  g.beginPath(); g.arc(C, C, R, 0, 7); g.clip();
  g.fillStyle = '#31404a'; g.fillRect(0, 0, W, W);
  g.translate(C, C); g.rotate(-S.yaw); g.scale(K, K);
  for (let tx = Math.floor((cx - reach) / 256); tx <= Math.floor((cx + reach) / 256); tx++)
    for (let ty = Math.floor((cy - reach) / 256); ty <= Math.floor((cy + reach) / 256); ty++) {
      const img = ignTile(Z, tx, ty); if (img) g.drawImage(img, tx * 256 - cx, ty * 256 - cy, 256.5, 256.5);
    }
  g.restore();
  g.fillStyle = 'rgba(14,20,28,.46)'; g.beginPath(); g.arc(C, C, R, 0, 7); g.fill();
  g.save(); g.beginPath(); g.arc(C, C, R, 0, 7); g.clip(); turn(spider, T * 0.05 - S.yaw * 0.35); g.restore();
  turn(compass, -S.yaw); g.drawImage(bezel, 0, 0, W, W);

  const c = Math.cos(S.yaw), s = Math.sin(S.yaw);
  /** Position sur le cadran, ramenée au bord si `keep` ; null si hors du cadran */
  const spot = (p: THREE.Vector3, keep: boolean) => {
    const dx = (p.x - S.pos.x) / mpp * K, dy = (p.z - S.pos.z) / mpp * K;
    const x = dx * c + dy * s, y = -dx * s + dy * c, l = Math.hypot(x, y), far = l > R - 7;
    if (far && !keep) return null;
    const k = far ? (R - 7) / l : 1; return { x: C + x * k, y: C + y * k };
  };
  g.lineWidth = 1.4; g.strokeStyle = '#1a0d05';
  if (S.game === 'balade') {
    g.font = '700 10px system-ui'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    const next = places.filter(p => !p.found).sort((a, b) => a.pos.distanceToSquared(S.pos) - b.pos.distanceToSquared(S.pos))[0];
    for (const p of [...communes, ...places]) {
      const q = spot(p.pos, p === next); if (!q) continue;
      const r = p.kind === 'lieu' ? 6 : 4;
      g.fillStyle = p.found ? '#8fa3b5' : p.kind === 'lieu' ? '#ffcf5c' : '#7fd6c2';
      g.beginPath(); g.moveTo(q.x, q.y - r); g.lineTo(q.x + r * 0.8, q.y); g.lineTo(q.x, q.y + r); g.lineTo(q.x - r * 0.8, q.y); g.closePath(); g.stroke(); g.fill();
    }
  }
  // Ennemis : éclats rouges, chevron au-dessus ou en dessous selon l'altitude
  for (const f of foes) {
    const q = spot(f.pos, true)!, r = f.type === 'corbeau' ? 5.5 : 8, dy = f.pos.y - S.pos.y;
    g.fillStyle = f.type === 'boss' ? '#ffb13d' : '#ff4433';
    g.beginPath(); g.moveTo(q.x, q.y - r); g.lineTo(q.x + r * 0.62, q.y - r * 0.1); g.lineTo(q.x + r * 0.18, q.y + r); g.lineTo(q.x - r * 0.62, q.y + r * 0.2); g.closePath(); g.stroke(); g.fill();
    if (Math.abs(dy) > 25) {
      const u = dy > 0 ? -1 : 1, y = q.y + u * (r + 3);
      g.fillStyle = '#fff'; g.beginPath(); g.moveTo(q.x - 4, y); g.lineTo(q.x, y + u * 5); g.lineTo(q.x + 4, y); g.closePath(); g.stroke(); g.fill();
    }
  }
  for (const m of missiles) if (!m.mine) { const q = spot(m.mesh.position, false); if (q) { g.fillStyle = '#ffe600'; g.beginPath(); g.arc(q.x, q.y, 3, 0, 7); g.stroke(); g.fill(); } }
  g.fillStyle = stealth() ? '#4de1ff' : '#fff'; g.strokeStyle = '#000';
  g.beginPath(); g.moveTo(C, C - 10); g.lineTo(C + 7, C + 8); g.lineTo(C, C + 4); g.lineTo(C - 7, C + 8); g.closePath(); g.fill(); g.stroke();
}
