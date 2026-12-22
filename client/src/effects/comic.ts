// Onomatopées de bande dessinée : un éclat cerné d'encre qui jaillit puis disparaît
import * as THREE from 'three';
import { clamp } from '../engine/math';
import { camera, scene } from '../engine/scene';

const cache = new Map<string, THREE.CanvasTexture>(), FONT = '"Saira Stencil One", Impact, "Arial Black", sans-serif';
function burstTexture(word: string) {
  const old = cache.get(word); if (old) return old;
  const c = document.createElement('canvas'); c.width = 512; c.height = 320;
  const g = c.getContext('2d')!, t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; cache.set(word, t);
  const star = (k: number) => {
    g.beginPath();
    for (let i = 0; i < 28; i++) { const a = i * Math.PI / 14, r = (i % 2 ? 0.7 : 0.88 + 0.12 * Math.sin(i * 2.7)) * k; g.lineTo(256 + Math.cos(a) * 246 * r, 160 + Math.sin(a) * 152 * r); }
    g.closePath();
  };
  const paint = () => {
    g.clearRect(0, 0, 512, 320); g.lineJoin = 'round';
    star(1); g.fillStyle = '#14121c'; g.fill(); star(0.92); g.fillStyle = '#e33a22'; g.fill(); star(0.74); g.fillStyle = '#ffc83d'; g.fill();
    g.save(); g.translate(256, 164); g.rotate(-0.08);
    let px = 110; do { g.font = `${px}px ${FONT}`; px -= 6; } while (g.measureText(word).width > 330);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 20; g.strokeStyle = '#14121c'; g.strokeText(word, 0, 0); g.fillStyle = '#ffffff'; g.fillText(word, 0, 0);
    g.restore(); t.needsUpdate = true;
  };
  paint(); document.fonts.load('60px "Saira Stencil One"', word).then(paint, () => {});
  return t;
}
const LIFE = 0.75;
const pool = Array.from({ length: 6 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, depthTest: false, fog: false })); s.visible = false; s.renderOrder = 5; scene.add(s); return { s, t: 0, size: 1 }; });
let next = 0;
/** Fait jaillir un mot à cet endroit. `size` : largeur en mètres, agrandie au loin pour rester lisible, réduite de près pour ne pas cacher la vue */
export function shout(p: THREE.Vector3, word: string, size: number) {
  const o = pool[next]; next = (next + 1) % pool.length;
  o.s.material.map = burstTexture(word); o.s.material.needsUpdate = true; o.s.material.rotation = (Math.random() - 0.5) * 0.35;
  o.s.position.copy(p); o.t = 0; o.size = size; o.s.visible = true;
}
export function updateShouts(dt: number) {
  for (const o of pool) if (o.s.visible) {
    o.t += dt; const k = o.t / LIFE; if (k >= 1) { o.s.visible = false; continue; }
    const d = camera.position.distanceTo(o.s.position), pop = k < 0.18 ? k / 0.18 * 1.2 : 1 + 0.2 * Math.max(0, 1 - (k - 0.18) / 0.12), w = pop * clamp(o.size, d * 0.13, Math.min(60, d * 0.36));
    o.s.scale.set(w, w * 0.625, 1); o.s.material.opacity = clamp((1 - k) / 0.25, 0, 1); o.s.position.y += dt * 3;
  }
}
export function clearShouts() { for (const o of pool) o.s.visible = false; }
