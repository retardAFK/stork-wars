// Radar : plan de la ville cerclé d'encre, cap vers le haut
import { hidden, type Vec } from '@stork-wars/shared';
import { D2R, toGeo } from '../engine/geo';
import { communes, places } from '../game/stroll';
import { S, allies, foes, stealth, versus, world } from '../game/state';
import { BONUS_LOOK } from '../game/zone';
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
const INK = '#14121c', PAPER = '#fff', YELLOW = '#ffc83d', RED = '#e33a22';
// Lunette fixe : un trait d'encre épais
const bezel = dial(c => {
  c.strokeStyle = INK; c.lineWidth = 7; c.beginPath(); c.arc(0, 0, C - 3.5, 0, 7); c.stroke();
  c.lineWidth = 3; c.beginPath(); c.arc(0, 0, R, 0, 7); c.stroke();
});
// Rose des vents, tourne avec le cap
const compass = dial(c => {
  c.lineWidth = C - 5 - R; c.strokeStyle = PAPER; c.beginPath(); c.arc(0, 0, (C - 5 + R) / 2, 0, 7); c.stroke();
  for (let i = 0; i < 36; i++) {
    const a = i * Math.PI / 18, big = i % 3 === 0; if (i % 9 === 0) continue;
    c.strokeStyle = INK; c.lineWidth = big ? 2.6 : 1.2;
    c.beginPath(); c.moveTo(Math.sin(a) * (R + 2), -Math.cos(a) * (R + 2)); c.lineTo(Math.sin(a) * (R + (big ? 11 : 6)), -Math.cos(a) * (R + (big ? 11 : 6))); c.stroke();
  }
  c.font = '800 16px "Sofia Sans Condensed", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  ['N', 'E', 'S', 'O'].forEach((n, i) => { c.save(); c.rotate(i * Math.PI / 2); c.fillStyle = i ? INK : '#c22c18'; c.fillText(n, 0, -(R + 9)); c.restore(); });
});
// Anneaux de distance et ligne de visée
const range = dial(c => {
  c.strokeStyle = 'rgba(20,18,28,.45)'; c.lineWidth = 1.5; c.setLineDash([6, 5]);
  for (const r of [R / 3, R * 2 / 3]) { c.beginPath(); c.arc(0, 0, r, 0, 7); c.stroke(); }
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
  g.fillStyle = 'rgba(255,255,255,.3)'; g.beginPath(); g.arc(C, C, R, 0, 7); g.fill();
  g.drawImage(range, 0, 0, W, W);
  turn(compass, -S.yaw); g.drawImage(bezel, 0, 0, W, W);

  const c = Math.cos(S.yaw), s = Math.sin(S.yaw);
  /** Position sur le cadran, ramenée au bord si `keep` ; null si hors du cadran */
  const spot = (p: Vec, keep: boolean) => {
    const dx = (p.x - S.pos.x) / mpp * K, dy = (p.z - S.pos.z) / mpp * K;
    const x = dx * c + dy * s, y = -dx * s + dy * c, l = Math.hypot(x, y), far = l > R - 7;
    if (far && !keep) return null;
    const k = far ? (R - 7) / l : 1; return { x: C + x * k, y: C + y * k };
  };
  g.lineWidth = 2.4; g.lineJoin = 'round'; g.strokeStyle = INK;
  if (S.game === 'balade') {
    g.font = '700 10px system-ui'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    const next = places.filter(p => !p.found).sort((a, b) => a.pos.distanceToSquared(S.pos) - b.pos.distanceToSquared(S.pos))[0];
    for (const p of [...communes, ...places]) {
      const q = spot(p.pos, p === next); if (!q) continue;
      const r = p.kind === 'lieu' ? 6 : 4;
      g.fillStyle = p.found ? '#b9bcc6' : p.kind === 'lieu' ? YELLOW : '#57c7ff';
      g.beginPath(); g.moveTo(q.x, q.y - r); g.lineTo(q.x + r * 0.8, q.y); g.lineTo(q.x, q.y + r); g.lineTo(q.x - r * 0.8, q.y); g.closePath(); g.stroke(); g.fill();
    }
  }
  // Battle royale : zone actuelle en trait plein, zone suivante en pointillés, bonus en petits carrés
  if (versus.royale) {
    const { zone, next } = versus.royale; g.save(); g.beginPath(); g.arc(C, C, R - 2, 0, 7); g.clip();
    const ring = (o: { x: number; z: number; r: number }, color: string, dash: number[]) => {
      const dx = (o.x - S.pos.x) / mpp * K, dy = (o.z - S.pos.z) / mpp * K; g.beginPath(); g.arc(C + dx * c + dy * s, C - dx * s + dy * c, o.r / mpp * K, 0, 7);
      g.setLineDash(dash); g.strokeStyle = INK; g.lineWidth = 7; g.stroke(); g.strokeStyle = color; g.lineWidth = 3.5; g.stroke();
    };
    if (next.r > 1) ring(next, '#fff', [7, 6]); ring(zone, YELLOW, []); g.restore(); g.lineWidth = 2.4; g.strokeStyle = INK;
    for (const b of versus.bonus) { const q = spot(b.pos, false); if (q) { g.fillStyle = BONUS_LOOK[b.kind].color; g.beginPath(); g.rect(q.x - 3.5, q.y - 3.5, 7, 7); g.stroke(); g.fill(); } }
  }
  // Alliés : ailes bleues, et une croix s'il faut les relever
  for (const a of allies) {
    if (a.down?.out) continue;
    const q = spot(a.pos, true)!; g.save(); g.translate(q.x, q.y); g.fillStyle = a.down ? YELLOW : '#57c7ff'; g.beginPath();
    if (a.down) { g.rect(-2.5, -7, 5, 14); g.rect(-7, -2.5, 14, 5); } else { g.rotate(a.yaw - S.yaw); g.moveTo(0, -8); g.lineTo(6, 6); g.lineTo(0, 3); g.lineTo(-6, 6); g.closePath(); }
    g.stroke(); g.fill(); g.restore();
  }
  // Ennemis : éclats rouges, chevron au-dessus ou en dessous selon l'altitude
  for (const f of foes) {
    if (hidden(f)) continue;
    const q = spot(f.pos, S.game !== 'royale' || f === S.target); if (!q) continue;   // en battle royale, le radar ne trahit que les oiseaux proches
    const r = f.type === 'corbeau' ? 5.5 : 8, dy = f.pos.y - S.pos.y;
    g.fillStyle = f.type === 'boss' ? YELLOW : RED;
    g.beginPath(); g.moveTo(q.x, q.y - r); g.lineTo(q.x + r * 0.62, q.y - r * 0.1); g.lineTo(q.x + r * 0.18, q.y + r); g.lineTo(q.x - r * 0.62, q.y + r * 0.2); g.closePath(); g.stroke(); g.fill();
    if (versus.pings.has(f)) { g.beginPath(); g.arc(q.x, q.y, 12 + 2 * Math.sin(performance.now() / 90), 0, 7); g.strokeStyle = YELLOW; g.lineWidth = 3; g.stroke(); g.strokeStyle = INK; g.lineWidth = 2.4; }
    if (Math.abs(dy) > 25) {
      const u = dy > 0 ? -1 : 1, y = q.y + u * (r + 3);
      g.fillStyle = '#fff'; g.beginPath(); g.moveTo(q.x - 4, y); g.lineTo(q.x, y + u * 5); g.lineTo(q.x + 4, y); g.closePath(); g.stroke(); g.fill();
    }
  }
  for (const m of world.missiles) if (m.by !== S) { const q = spot(m.p, false); if (q) { g.fillStyle = YELLOW; g.beginPath(); g.arc(q.x, q.y, 3, 0, 7); g.stroke(); g.fill(); } }
  g.fillStyle = stealth() ? '#57c7ff' : '#fff'; g.strokeStyle = INK;
  g.beginPath(); g.moveTo(C, C - 10); g.lineTo(C + 7, C + 8); g.lineTo(C, C + 4); g.lineTo(C - 7, C + 8); g.closePath(); g.fill(); g.stroke();
}
