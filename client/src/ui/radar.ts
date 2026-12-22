import * as THREE from 'three';
import { ignTileURL } from '../config';
import { D2R, toGeo } from '../engine/geo';
import { S, foes, missiles, stealth } from '../game/state';
import { $ } from './dom';

const mx = (lon: number) => (lon + 180) / 360;
const my = (lat: number) => (1 - Math.asinh(Math.tan(lat * D2R)) / Math.PI) / 2;
const imgCache = new Map<string, HTMLImageElement>();
function ignTile(z: number, x: number, y: number) {
  const k = `${z}/${x}/${y}`;
  let img = imgCache.get(k);
  if (!img) { img = new Image(); imgCache.set(k, img); img.src = ignTileURL(z, x, y); }
  return img;
}
const radar = $<HTMLCanvasElement>('radar').getContext('2d')!;
export function drawRadar() {
  const z = 15, n = 2 ** z * 256, g = toGeo(S.pos), W = 220, C = W / 2, cx = mx(g.lon) * n, cy = my(g.lat) * n;
  const mpp = 156543.03 * Math.cos(g.lat * D2R) / 2 ** z, k = 0.62, reach = C / k;  // ~560 m de rayon
  radar.clearRect(0, 0, W, W); radar.save();
  radar.beginPath(); radar.arc(C, C, C, 0, 7); radar.clip();
  radar.translate(C, C); radar.rotate(-S.yaw); radar.scale(k, k);
  for (let tx = Math.floor((cx - reach * 1.42) / 256); tx <= Math.floor((cx + reach * 1.42) / 256); tx++)
    for (let ty = Math.floor((cy - reach * 1.42) / 256); ty <= Math.floor((cy + reach * 1.42) / 256); ty++) {
      const img = ignTile(z, tx, ty);
      if (img.complete && img.naturalWidth) radar.drawImage(img, tx * 256 - cx, ty * 256 - cy, 256.5, 256.5);
    }
  radar.restore();
  radar.fillStyle = 'rgba(8,20,30,.38)'; radar.beginPath(); radar.arc(C, C, C, 0, 7); radar.fill();
  const c = Math.cos(S.yaw), s = Math.sin(S.yaw);
  const spot = (p: THREE.Vector3, color: string, size: number, clampEdge = true) => {
    let dx = (p.x - S.pos.x) / mpp * k, dy = (p.z - S.pos.z) / mpp * k;
    let x = dx * c + dy * s, y = -dx * s + dy * c; const l = Math.hypot(x, y);
    if (l > C - 7) { if (!clampEdge) return; x *= (C - 7) / l; y *= (C - 7) / l; }
    radar.fillStyle = color; radar.strokeStyle = '#000'; radar.lineWidth = 1.5; radar.beginPath(); radar.arc(C + x, C + y, size, 0, 7); radar.stroke(); radar.fill();
  };
  for (const f of foes) spot(f.pos, f.type === 'boss' ? '#ffb13d' : '#ff4d3d', f.type === 'corbeau' ? 4.5 : 7);
  for (const m of missiles) if (!m.mine) spot(m.mesh.position, '#ffe600', 3, false);
  radar.fillStyle = stealth() ? '#4de1ff' : '#fff'; radar.strokeStyle = '#000';
  radar.beginPath(); radar.moveTo(C, C - 10); radar.lineTo(C + 7, C + 8); radar.lineTo(C, C + 4); radar.lineTo(C - 7, C + 8); radar.closePath(); radar.fill(); radar.stroke();
}
