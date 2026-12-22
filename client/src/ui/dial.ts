// Cadran de l'accueil, d'après l'horloge astronomique de la cathédrale : 24 heures, midi en haut.
import * as THREE from 'three';

const SIZE = 1024, C = SIZE / 2;
const LAPIS = '#12295a', BRASS = '#dba94a', IVORY = '#f6efdf';

function layer(z: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas'); c.width = c.height = SIZE;
  const g = c.getContext('2d')!, map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const paint = () => { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, SIZE, SIZE); g.translate(C, C); draw(g); map.needsUpdate = true; };
  paint();
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, fog: false }));
  mesh.position.z = z; mesh.renderOrder = 1 + z;
  return { mesh, paint };
}
const circle = (g: CanvasRenderingContext2D, r: number, x = 0, y = 0) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); };
function star(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  g.beginPath();
  for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, k = i % 2 ? r * 0.36 : i % 4 ? r * 0.62 : r; g.lineTo(x + Math.sin(a) * k, y - Math.cos(a) * k); }
  g.closePath(); g.fill();
}

const face = layer(0, g => {
  circle(g, 400); g.fillStyle = 'rgba(18,41,90,.5)'; g.fill();                      // verre bleu, la ville reste visible
  g.beginPath(); g.arc(0, 0, 506, 0, Math.PI * 2); g.arc(0, 0, 400, 0, Math.PI * 2, true); g.fillStyle = LAPIS; g.fill();
  g.strokeStyle = BRASS;
  for (const [r, w] of [[502, 14], [402, 8], [388, 2]]) { circle(g, r); g.lineWidth = w; g.stroke(); }
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '600 58px "Grenze Gotisch Variable", serif';
  for (let i = 0; i < 96; i++) {
    g.save(); g.rotate(i * Math.PI / 48);
    g.fillStyle = BRASS; const h = i % 4 ? 8 : 18; g.fillRect(-1.5, -492, i % 4 ? 2 : 4, h);
    if (i % 4 === 0) { g.fillStyle = IVORY; g.fillText(String(i / 4 % 12 || 12), 0, -438); }
    g.restore();
  }
});
// Ciel tournant : écliptique décentrée et étoiles
const sky = layer(0.02, g => {
  g.strokeStyle = g.fillStyle = BRASS;
  for (const [r, w] of [[262, 9], [222, 3]]) { circle(g, r, 0, -112); g.lineWidth = w; g.stroke(); }
  for (let i = 0; i < 48; i++) {
    const a = i * Math.PI / 24, r = i % 4 ? 248 : 222;
    g.beginPath(); g.moveTo(Math.sin(a) * r, -112 - Math.cos(a) * r); g.lineTo(Math.sin(a) * 262, -112 - Math.cos(a) * 262); g.lineWidth = i % 4 ? 2 : 5; g.stroke();
  }
  for (let i = 0; i < 26; i++) { const a = i * 2.39996, r = 60 + 62 * Math.sqrt(i); star(g, Math.sin(a) * r, Math.cos(a) * r, 8 + i * 7 % 13); }
});
const hand = layer(0.04, g => {
  g.fillStyle = BRASS;
  g.beginPath(); g.moveTo(-7, 60); g.lineTo(7, 60); g.lineTo(4, -330); g.lineTo(-4, -330); g.closePath(); g.fill();
  circle(g, 20); g.fill();
  g.save(); g.translate(0, -340); star(g, 0, 0, 46); g.rotate(Math.PI / 8); star(g, 0, 0, 46); g.restore();
});
document.fonts.load('600 58px "Grenze Gotisch Variable"', '0123456789').then(face.paint);

const clock = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' });
/** Met l'aiguille à l'heure de Strasbourg */
export function setHand() {
  const part = (type: string) => Number(clock.formatToParts().find(p => p.type === type)!.value);
  hand.mesh.rotation.z = -((part('hour') + part('minute') / 60) / 24 - 0.5) * Math.PI * 2;
}
setHand();
export const dial = new THREE.Group();
dial.add(face.mesh, sky.mesh, hand.mesh);
export const turnSky = (angle: number) => { sky.mesh.rotation.z = angle; };
