// Carte de la Balade : communes et lieux découverts, téléportation par clic ou par recherche
import { COMMUNES, METROPOLE } from '@stork-wars/shared';
import { stopWind } from '../effects/audio';
import { toGeo } from '../engine/geo';
import { clamp } from '../engine/math';
import { keys } from '../game/input';
import { localHits, search, type Hit } from '../game/geocode';
import { S } from '../game/state';
import { communes, places, progress, teleport } from '../game/stroll';
import { $ } from './dom';
import { registerScreen } from './nav';
import { ignTile, latOf, lonOf, mx, my } from './plan';
import { toast } from './toast';

const screen = $('map'), canvas = $<HTMLCanvasElement>('mapview'), g = canvas.getContext('2d')!;
const field = $<HTMLInputElement>('mapsearch'), list = $('maphits'), note = $('mapnote');
const box = { x0: mx(METROPOLE.w), x1: mx(METROPOLE.e), y0: my(METROPOLE.n), y1: my(METROPOLE.s) };
const view = { x: 0, y: 0, zoom: 12.5 };                       // centre en Mercator, niveau de zoom continu
const byCode = new Map(communes.map(c => [c.id, c]));
let raf = 0, padUsed = false;
const scale = () => 2 ** view.zoom * 256;
const at = (px: number, py: number) => ({ x: view.x + (px - innerWidth / 2) / scale(), y: view.y + (py - innerHeight / 2) / scale() });
function bound() { view.zoom = clamp(view.zoom, 10.5, 17); view.x = clamp(view.x, box.x0, box.x1); view.y = clamp(view.y, box.y0, box.y1); }
function zoomAt(px: number, py: number, dz: number) {
  const p = at(px, py); view.zoom = clamp(view.zoom + dz, 10.5, 17);
  view.x = p.x - (px - innerWidth / 2) / scale(); view.y = p.y - (py - innerHeight / 2) / scale(); bound();
}
function draw() {
  raf = requestAnimationFrame(draw);
  const W = innerWidth, H = innerHeight, d = Math.min(2, devicePixelRatio);
  if (canvas.width !== Math.round(W * d) || canvas.height !== Math.round(H * d)) { canvas.width = Math.round(W * d); canvas.height = Math.round(H * d); }
  g.setTransform(d, 0, 0, d, 0, 0); g.fillStyle = '#1d2a35'; g.fillRect(0, 0, W, H);
  const n = scale(), z = clamp(Math.round(view.zoom), 10, 17), size = n / 2 ** z;
  const sx = (x: number) => (x - view.x) * n + W / 2, sy = (y: number) => (y - view.y) * n + H / 2;
  const a = at(0, 0), b = at(W, H);
  for (let tx = Math.floor(a.x * 2 ** z); tx <= b.x * 2 ** z; tx++) for (let ty = Math.floor(a.y * 2 ** z); ty <= b.y * 2 ** z; ty++) {
    const img = ignTile(z, tx, ty); if (img) g.drawImage(img, sx(tx / 2 ** z), sy(ty / 2 ** z), size + 0.5, size + 0.5);
  }
  g.fillStyle = 'rgba(18,26,36,.35)'; g.fillRect(0, 0, W, H);
  g.lineJoin = 'round'; g.strokeStyle = '#d9b05c'; g.lineWidth = 1.5;
  COMMUNES.forEach((c, i) => {                                 // une commune découverte prend sa couleur
    g.beginPath();
    for (const ring of c.contour) { ring.forEach(([lon, lat], k) => k ? g.lineTo(sx(mx(lon)), sy(my(lat))) : g.moveTo(sx(mx(lon)), sy(my(lat)))); g.closePath(); }
    if (byCode.get(c.code)!.found) { g.fillStyle = `hsl(${i * 137 % 360} 65% 55% / .38)`; g.fill(); }
    g.stroke();
  });
  g.textAlign = 'center';
  for (const s of [...communes, ...places]) {
    const x = sx(mx(s.lon)), y = sy(my(s.lat)); if (x < -80 || y < -40 || x > W + 80 || y > H + 40) continue;
    const lieu = s.kind === 'lieu'; if (lieu && view.zoom < 12) continue;
    const r = lieu ? 7 : 9;
    g.lineWidth = 2; g.strokeStyle = '#1a1208'; g.fillStyle = s.found ? (lieu ? '#ffcf5c' : '#ff9d4d') : '#dfe6ee';
    g.beginPath(); if (lieu) { g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath(); } else g.arc(x, y, r, 0, 7);
    g.fill(); g.stroke();
    if (lieu && view.zoom < 13.4) continue;
    g.font = `${lieu ? 600 : 700} ${lieu ? 12 : 13}px system-ui`; g.lineWidth = 4; g.strokeStyle = '#121a24d0';
    g.strokeText(s.nom, x, y + r + 14); g.fillStyle = s.found ? '#ffe3b0' : '#fff'; g.fillText(s.nom, x, y + r + 14);
  }
  const me = toGeo(S.pos), x = sx(mx(me.lon)), y = sy(my(me.lat));
  g.save(); g.translate(x, y); g.rotate(S.yaw); g.fillStyle = '#ff4433'; g.strokeStyle = '#fff'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(0, -14); g.lineTo(9, 10); g.lineTo(0, 5); g.lineTo(-9, 10); g.closePath(); g.fill(); g.stroke(); g.restore();
  if (padUsed) { g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.beginPath(); g.arc(W / 2, H / 2, 12, 0, 7); g.moveTo(W / 2 - 20, H / 2); g.lineTo(W / 2 + 20, H / 2); g.moveTo(W / 2, H / 2 - 20); g.lineTo(W / 2, H / 2 + 20); g.stroke(); }
}
export function toggleMap() {
  if (!screen.hidden) return close();
  if (S.mode !== 'play') return;
  if (S.game !== 'balade') return toast('La carte et la téléportation sont réservées à la Balade', 1500);
  const me = toGeo(S.pos); view.x = mx(me.lon); view.y = my(me.lat); bound();
  S.mode = 'pause'; keys.clear(); stopWind(); screen.hidden = false; padUsed = false;
  $('mapcount').textContent = progress(); field.value = ''; show([]); canvas.focus(); draw();
}
function close() { screen.hidden = true; cancelAnimationFrame(raf); clearTimeout(timer); pending?.abort(); S.mode = 'play'; (document.activeElement as HTMLElement | null)?.blur(); }
function go(lat: number, lon: number, nom: string) { close(); teleport(lat, lon, nom); }
function goPoint(px: number, py: number) {
  const p = at(px, py);
  if (p.x < box.x0 || p.x > box.x1 || p.y < box.y0 || p.y > box.y1) return toast("Hors de l'Eurométropole", 1100);
  const near = [...places, ...communes].find(s => (s.kind === 'commune' || view.zoom >= 12) && Math.hypot((mx(s.lon) - p.x) * scale(), (my(s.lat) - p.y) * scale()) < 16);
  near ? go(near.lat, near.lon, near.nom) : go(latOf(p.y), lonOf(p.x), 'Téléportation');
}

// Glisser pour se déplacer, pincer ou molette pour zoomer, toucher pour partir
const touches = new Map<number, { x: number; y: number }>();
let travel = 0;
canvas.addEventListener('pointerdown', e => { if (!touches.size) travel = 0; else travel = 99; touches.set(e.pointerId, { x: e.clientX, y: e.clientY }); canvas.setPointerCapture(e.pointerId); padUsed = false; });
canvas.addEventListener('pointermove', e => {
  const p = touches.get(e.pointerId); if (!p) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y;
  if (touches.size === 2) {
    const o = [...touches].find(([id]) => id !== e.pointerId)![1];
    zoomAt(o.x, o.y, Math.log2(Math.max(10, Math.hypot(e.clientX - o.x, e.clientY - o.y)) / Math.max(10, Math.hypot(p.x - o.x, p.y - o.y))));
  } else { travel += Math.hypot(dx, dy); if (travel > 6) { view.x -= dx / scale(); view.y -= dy / scale(); bound(); } }
  p.x = e.clientX; p.y = e.clientY;
});
canvas.addEventListener('pointerup', e => { const one = touches.size === 1; if (touches.delete(e.pointerId) && one && travel <= 6 && e.button === 0) goPoint(e.clientX, e.clientY); });
canvas.addEventListener('pointercancel', e => { touches.delete(e.pointerId); });
canvas.addEventListener('wheel', e => { e.preventDefault(); zoomAt(e.clientX, e.clientY, clamp(-e.deltaY * 0.003, -0.6, 0.6)); }, { passive: false });
$('mapclose').onclick = close;

// Recherche avec suggestions, 300 ms après la dernière frappe
let timer: ReturnType<typeof setTimeout> | undefined, pending: AbortController | null = null, hits: Hit[] = [];
function show(h: Hit[], msg = '') {
  hits = h; note.textContent = msg;
  list.replaceChildren(...h.map(x => {
    const b = document.createElement('button'), s = document.createElement('small');
    b.append(x.nom, s); s.textContent = x.detail; b.onclick = () => go(x.lat, x.lon, x.nom); return b;
  }));
}
field.oninput = () => {
  clearTimeout(timer); pending?.abort();
  const q = field.value.trim(); show(localHits(q).slice(0, 8));
  if (q.length < 3) return;
  timer = setTimeout(async () => {
    const mine = pending = new AbortController();
    try {
      const r = await search(q, mine.signal); if (mine !== pending) return;
      show(r.hits, r.partial ? "Le service d'adresses ne répond pas entièrement : la liste est peut-être incomplète." : r.hits.length ? '' : "Aucun résultat dans l'Eurométropole.");
    } catch { /* recherche remplacée par une plus récente */ }
  }, 300);
};
field.onkeydown = e => { if (e.key === 'Enter' && hits[0]) { e.preventDefault(); go(hits[0].lat, hits[0].lon, hits[0].nom); } };

// Manette : stick pour déplacer, gâchettes pour zoomer, A pour partir ; la croix va à la recherche et aux résultats
registerScreen('map', { back: close, pad(held, ax, ay, edge) {
  if (edge[8]) { close(); return true; }
  if (ax || ay) { padUsed = true; canvas.focus(); view.x += ax * 9 / scale(); view.y += ay * 9 / scale(); bound(); }
  if (held[6] || held[7]) { padUsed = true; zoomAt(innerWidth / 2, innerHeight / 2, held[7] ? 0.03 : -0.03); }
  if (edge[0] && document.activeElement === canvas) { goPoint(innerWidth / 2, innerHeight / 2); return true; }
  return !(edge[0] || held[12] || held[13] || held[14] || held[15]);
} });
