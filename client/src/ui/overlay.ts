import { hidden } from '@stork-wars/shared';
import * as THREE from 'three';
import { D2R } from '../engine/geo';
import { V, clamp, fwd, tmpA, tmpC } from '../engine/math';
import { camera } from '../engine/scene';
import { T } from '../engine/time';
import { ox } from '../engine/view';
import { cam } from '../game/camera';
import { CROSS, CROSS_KILL, NUMBER, cross, liveMarks } from '../game/marks';
import { netId } from '../online/match';
import { S, allies, foes, isVersus, versus, world, type Ally } from '../game/state';
import { BONUS_LOOK } from '../game/zone';
import { communes, places, type Spot } from '../game/stroll';

const pv = V(), above = V();
function project(p: THREE.Vector3) {
  pv.copy(p).applyMatrix4(camera.matrixWorldInverse);
  const behind = pv.z > -0.5, vx = pv.x, vy = pv.y;
  pv.applyMatrix4(camera.projectionMatrix);
  return { x: (pv.x + 1) / 2 * innerWidth, y: (1 - pv.y) / 2 * innerHeight, behind, vx, vy, on: !behind && Math.abs(pv.x) < 0.96 && Math.abs(pv.y) < 0.92 };
}
const INK = '#14121c', YELLOW = '#ffc83d', RED = '#e33a22', BLUE = '#57c7ff';
const font = (px: number) => `800 ${px}px "Sofia Sans Condensed", sans-serif`;
/** Trait cerné d'encre, comme en bande dessinée */
function inked(color: string, width: number, path: () => void) {
  ox.lineJoin = ox.lineCap = 'round';
  ox.strokeStyle = INK; ox.lineWidth = width + 4; path(); ox.strokeStyle = color; ox.lineWidth = width; path();
}
/** Texte cerné d'encre */
function label(text: string, x: number, y: number, color = '#fff') {
  ox.lineJoin = 'round'; ox.lineWidth = 4; ox.strokeStyle = INK; ox.strokeText(text, x, y); ox.fillStyle = color; ox.fillText(text, x, y);
}
function line(pts: [number, number][]) { ox.beginPath(); pts.forEach(([x, y], i) => i ? ox.lineTo(x, y) : ox.moveTo(x, y)); ox.stroke(); }
/** Balade : nom et distance des lieux et communes les plus proches */
function drawSpots() {
  const flat = (p: THREE.Vector3) => Math.hypot(p.x - S.pos.x, p.z - S.pos.z);
  const near = (l: Spot[], max: number, n: number) => l.map(s => ({ s, d: flat(s.pos) })).filter(o => o.d < max && o.d > 90).sort((a, b) => a.d - b.d).slice(0, n);
  const taken: [number, number, number][] = [];                // étiquettes déjà posées : x, y, demi-largeur
  for (const { s, d } of [...near(places, 5000, 5), ...near(communes, 7000, 4)]) {
    const p = project(above.copy(s.pos).setY(s.kind === 'lieu' ? 95 : 130)); if (!p.on) continue;
    const w = s.nom.length * 3.8 + 6;
    if (taken.some(([x, y, v]) => Math.abs(x - p.x) < v + w && Math.abs(y - p.y) < 36)) continue;
    taken.push([p.x, p.y, w]);
    const c = s.found ? '#d4d6dd' : s.kind === 'lieu' ? YELLOW : '#57c7ff', r = s.kind === 'lieu' ? 6 : 4;
    ox.globalAlpha = s.found ? 0.6 : 1; ox.fillStyle = c;
    ox.beginPath(); ox.moveTo(p.x, p.y - r); ox.lineTo(p.x + r, p.y); ox.lineTo(p.x, p.y + r); ox.lineTo(p.x - r, p.y); ox.closePath(); ox.lineWidth = 4; ox.strokeStyle = INK; ox.stroke(); ox.fill();
    ox.font = font(s.kind === 'lieu' ? 16 : 15); label(s.nom, p.x, p.y - r - 20, c);
    ox.font = font(13); label(d < 1000 ? `${Math.round(d / 10) * 10} m` : `${(d / 1000).toFixed(1).replace('.', ',')} km`, p.x, p.y - r - 6, c);
  }
  ox.globalAlpha = 1;
}
/** Flèche au bord de l'écran, vers ce qui est hors champ */
function pointer(p: ReturnType<typeof project>, W: number, H: number, color: string) {
  const a = Math.atan2(-p.vy, p.vx), x = W / 2 + Math.cos(a) * W * 0.4, y = H / 2 + Math.sin(a) * H * 0.36;
  ox.save(); ox.translate(x, y); ox.rotate(a); ox.fillStyle = color; ox.strokeStyle = INK; ox.lineWidth = 5; ox.lineJoin = 'round';
  ox.beginPath(); ox.moveTo(12, 0); ox.lineTo(-7, -9); ox.lineTo(-3, 0); ox.lineTo(-7, 9); ox.closePath(); ox.stroke(); ox.fill(); ox.restore();
  return { x, y };
}
/** Croix de secours, avec l'anneau du sauvetage en cours */
function rescueMark(x: number, y: number, save: number) {
  ox.fillStyle = INK; ox.beginPath(); ox.arc(x, y, 19, 0, 7); ox.fill();
  ox.fillStyle = YELLOW; ox.fillRect(x - 3.5, y - 10, 7, 20); ox.fillRect(x - 10, y - 3.5, 20, 7);
  if (save > 0) { ox.strokeStyle = BLUE; ox.lineWidth = 5; ox.beginPath(); ox.arc(x, y, 19, -Math.PI / 2, -Math.PI / 2 + Math.min(1, save) * Math.PI * 2); ox.stroke(); }
}
/** Allié : son nom au-dessus de lui, ou un appel à l'aide s'il est abattu */
function drawAlly(a: Ally, W: number, H: number) {
  if (a.down?.out) return;
  const p = project(above.copy(a.pos).setY(a.pos.y + 4)), d = a.pos.distanceTo(S.pos); ox.font = font(15);
  if (a.down) {
    const q = p.on ? { x: p.x, y: p.y - 18 } : pointer(p, W, H, YELLOW), y = p.on ? q.y : q.y - 26;
    rescueMark(q.x, y, a.down.save); label(`Relever ${a.name} : ${Math.ceil(a.down.bleed)} s · ${Math.round(d)} m`, q.x, y - 26, YELLOW); return;
  }
  if (!p.on) return void pointer(p, W, H, BLUE);
  const w = 46, hp = Math.max(0, a.hp / a.max);
  label(a.name, p.x, p.y - 14, BLUE); ox.fillStyle = INK; ox.fillRect(p.x - w / 2 - 2, p.y - 10, w + 4, 8); ox.fillStyle = hp > 0.3 ? BLUE : RED; ox.fillRect(p.x - w / 2, p.y - 8, w * hp, 4);
}
/** Ennemi signalé par un équipier */
function pingMark(x: number, y: number) {
  const k = 1 + 0.15 * Math.sin(T * 9); ox.fillStyle = YELLOW; ox.strokeStyle = INK; ox.lineWidth = 5; ox.lineJoin = 'round';
  ox.beginPath(); ox.moveTo(x, y + 13 * k); ox.lineTo(x - 11 * k, y - 9 * k); ox.lineTo(x + 11 * k, y - 9 * k); ox.closePath(); ox.stroke(); ox.fill();
}
/** Nom et distance des trois bonus les plus proches */
function drawBonus() {
  const near = versus.bonus.map(b => ({ b, d: Math.hypot(b.pos.x - S.pos.x, b.pos.y - S.pos.y, b.pos.z - S.pos.z) })).filter(o => o.d < 500).sort((a, b) => a.d - b.d).slice(0, 3);
  for (const { b, d } of near) { const p = project(above.set(b.pos.x, b.pos.y - 7, b.pos.z)); if (p.on) label(`${BONUS_LOOK[b.kind].nom} · ${Math.round(d)} m`, p.x, p.y + 18, BONUS_LOOK[b.kind].color); }
}
/** Croix sur le réticule à chaque coup porté : jaune, plus grande pour un missile, rouge quand l'ennemi tombe */
function drawCross(x: number, y: number) {
  const k = (T - cross.at) / (cross.dead ? CROSS_KILL : CROSS); if (k < 0 || k >= 1) return;
  const r0 = (cross.dead ? 11 : 9) + 5 * (1 - k), r1 = r0 + (cross.dead ? 17 : cross.heavy ? 14 : 11);
  ox.globalAlpha = Math.min(1, (1 - k) * 2);
  inked(cross.dead ? RED : YELLOW, cross.dead ? 5 : 4, () => {
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) line([[x + a * r0 * 0.7, y + b * r0 * 0.7], [x + a * r1 * 0.7, y + b * r1 * 0.7]]);
  });
  ox.globalAlpha = 1;
}
/** Dégâts infligés, à droite de la cible : ils grossissent à chaque coup, puis montent et s'effacent */
function drawNumbers(focal: number) {
  ox.save(); ox.textAlign = 'left';
  for (const m of liveMarks()) {
    const p = project(m.at); if (!p.on) continue;
    const age = T - m.since, k = age / NUMBER, s = clamp(m.radius * focal / Math.max(1, camera.position.distanceTo(m.at)), 13, 80);
    const px = (m.dead ? 38 : m.heavy ? 34 : 27) * (1 + 0.45 * Math.max(0, 1 - age / 0.12));
    ox.globalAlpha = Math.min(1, (1 - k) * 2.5); ox.font = `400 ${px}px "Saira Stencil One", sans-serif`;
    label(String(Math.max(1, Math.round(m.total))), p.x + s + 12, p.y + 6 - 26 * k * k, m.dead ? RED : m.shielded ? BLUE : m.heavy ? YELLOW : '#fff');
  }
  ox.restore();
}
/** Place du joueur éliminé */
const place = () => versus.rows.find(r => r.id === netId())?.place ?? 0;
/** Traits de vitesse du turbo, du bord vers le centre */
function speedLines(W: number, H: number) {
  if (cam.turbo < 0.05) return;
  const R = Math.hypot(W, H) / 2;
  ox.strokeStyle = '#fff'; ox.lineWidth = 2.6;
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
  if (S.game !== 'balade' && !S.down && !r.behind && !(S.move && !S.move.side)) {
    inked('#fff', 2.5, () => {
      ox.beginPath(); ox.arc(r.x, r.y, 13, 0, 7); ox.stroke();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) line([[r.x + dx * 18, r.y + dy * 18], [r.x + dx * 26, r.y + dy * 26]]);
    });
    ox.fillStyle = YELLOW; ox.fillRect(r.x - 2, r.y - 2, 4, 4);
  }
  const focal = H / 2 / Math.tan(camera.fov * D2R / 2);
  ox.font = font(15); ox.textAlign = 'center';
  if (S.game === 'balade') drawSpots();
  if (versus.royale) drawBonus();
  const crowd = S.game === 'royale';
  for (const f of foes) {
    if (hidden(f) || crowd && f !== S.target && f.pos.distanceTo(S.pos) > 700) continue;   // à 16, les plus lointains encombreraient l'écran
    const p = project(f.pos), dist = f.pos.distanceTo(S.pos), sel = f === S.target;
    if (p.on) {
      const s = clamp(f.radius * focal / Math.max(1, p.behind ? 1 : camera.position.distanceTo(f.pos)), 13, 80);
      const color = f.hit > 0 ? '#fff' : sel ? S.lock >= 1 ? RED : YELLOW : '#fff';
      inked(color, sel ? 3.5 : 2, () => {
        for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) line([[p.x + a * s, p.y + b * s * 0.55], [p.x + a * s, p.y + b * s], [p.x + a * s * 0.55, p.y + b * s]]);
        if (sel && S.lock >= 1) line([[p.x, p.y - s - 6], [p.x + s + 6, p.y], [p.x, p.y + s + 6], [p.x - s - 6, p.y], [p.x, p.y - s - 6]]);
        if (sel && S.lock < 1) { ox.beginPath(); ox.arc(p.x, p.y, s + 9, -Math.PI / 2, -Math.PI / 2 + S.lock * Math.PI * 2); ox.stroke(); }
      });
      ox.fillStyle = INK; ox.fillRect(p.x - s - 2, p.y - s - 14, s * 2 + 4, 9);
      ox.fillStyle = RED; ox.fillRect(p.x - s, p.y - s - 12, s * 2 * Math.max(0, f.hp / f.max), 5);
      label(`${Math.round(dist)} m`, p.x, p.y + s + 18);
      if (sel && S.lock >= 1) label('Verrouillé', p.x, p.y - s - 20, YELLOW);
      if (sel && f.type === 'boss' || f.type === 'rival' && (sel || dist < 260)) label(f.name, p.x, p.y + s + 35, sel ? YELLOW : '#fff');
      if (versus.pings.has(f)) pingMark(p.x, p.y - s - 42);
    } else if (sel || versus.pings.has(f) || !crowd || dist < 350) {
      pointer(p, W, H, sel ? YELLOW : RED);
    }
  }
  drawNumbers(focal);
  if (!S.down && !r.behind) drawCross(r.x, r.y);
  for (const a of allies) drawAlly(a, W, H);
  let incoming = false;
  for (const m of world.missiles) if (m.target === S) {
    incoming = true;
    const p = project(tmpA.set(m.p.x, m.p.y, m.p.z));
    if (p.on) inked(YELLOW, 3, () => { ox.beginPath(); ox.arc(p.x, p.y, 15, 0, 7); ox.stroke(); });
  }
  if (incoming && T % 0.4 < 0.25) { ox.font = '400 26px "Saira Stencil One", sans-serif'; label('Missile !', W / 2, H * 0.68, YELLOW); }
  if (S.down && isVersus()) {
    const lost = S.game === 'royale', n = versus.royale?.alive ?? 0;
    ox.font = '400 30px "Saira Stencil One", sans-serif'; label(lost ? `Éliminé : ${place()}e sur ${versus.rows.length}` : S.down.bleed > 0 && !versus.killer ? 'En route !' : 'Abattu !', W / 2, H * 0.6, YELLOW);
    ox.font = font(18); if (versus.killer) label(`par ${versus.killer}`, W / 2, H * 0.6 + 26);
    label(lost ? `Encore ${n} en course. Pause pour quitter.` : `Retour dans ${Math.max(1, S.down.bleed)} s`, W / 2, H * 0.6 + (versus.killer ? 50 : 28)); return;
  }
  if (S.down) {
    ox.font = '400 30px "Saira Stencil One", sans-serif'; label(S.down.out ? 'Hors combat' : S.down.save > 0 ? 'On te relève !' : 'À terre !', W / 2, H * 0.6, YELLOW);
    ox.font = font(18); label(S.down.out ? 'Tu reviens à la fin de la vague' : `Un allié peut te relever pendant ${Math.ceil(S.down.bleed)} s`, W / 2, H * 0.6 + 28);
    if (!S.down.out) rescueMark(W / 2, H * 0.6 - 48, S.down.save);
    return;
  }
  if (S.hurt > 0.01 || S.hp < S.spec.hp * 0.25) {
    const a = Math.max(S.hurt * 0.6, S.hp < S.spec.hp * 0.25 ? 0.18 + 0.1 * Math.sin(T * 6) : 0);
    const g = ox.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.65);
    g.addColorStop(0, 'rgba(220,30,20,0)'); g.addColorStop(1, `rgba(220,30,20,${a})`);
    ox.fillStyle = g; ox.fillRect(0, 0, W, H);
  }
}
