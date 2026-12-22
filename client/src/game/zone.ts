// Battle royale : le mur de la zone et les bonus à ramasser
import { type BonusKind } from '@stork-wars/shared';
import * as THREE from 'three';
import { damp } from '../engine/math';
import { camera, scene } from '../engine/scene';
import { T } from '../engine/time';
import { S, versus } from './state';

// Mur : rubalise jaune et encre, bien visible de près, à peine teinté au loin
const wall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 96, 1, true), new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { time: { value: 0 } },
  vertexShader: 'varying vec3 w; void main(){ vec4 p = modelMatrix * vec4(position, 1.); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
  fragmentShader: `uniform float time; varying vec3 w; void main(){
    float d = distance(w, cameraPosition), s = fract((w.x + w.z + w.y * 1.4 + time * 6.) / 46.), near = 1. - smoothstep(60., 620., d), up = 1. - smoothstep(120., 520., w.y);
    vec3 c = s < .5 ? vec3(1., .57, .045) : vec3(.007, .006, .012);
    gl_FragColor = vec4(c, up * (s < .5 ? .14 + .5 * near : .06 + .42 * near));
    #include <colorspace_fragment>
  }` }));
wall.visible = false; wall.frustumCulled = false; wall.renderOrder = 1; scene.add(wall);
const zone = { x: 0, z: 0, r: 0 };

export const BONUS_LOOK: Record<BonusKind, { nom: string; color: string; got: string }> = {
  coque: { nom: 'Réparation', color: '#57c7ff', got: 'Coque réparée' }, armes: { nom: 'Munitions', color: '#e33a22', got: 'Munitions pleines' },
  turbo: { nom: 'Turbo', color: '#ffc83d', got: 'Turbo et figures au maximum' }, pouvoir: { nom: 'Pouvoir', color: '#ffffff', got: 'Pouvoir prêt' },
};
/** Plaque à coins coupés, avec le dessin du bonus */
function plate(kind: BonusKind) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!, INK = '#14121c';
  const cut = (m: number, k: number) => { g.beginPath(); g.moveTo(m, m); g.lineTo(128 - m - k, m); g.lineTo(128 - m, m + k); g.lineTo(128 - m, 128 - m); g.lineTo(m + k, 128 - m); g.lineTo(m, 128 - m - k); g.closePath(); g.fill(); };
  g.fillStyle = INK; cut(4, 26); g.fillStyle = BONUS_LOOK[kind].color; cut(13, 22); g.fillStyle = INK; g.beginPath();
  if (kind === 'coque') { g.rect(54, 32, 20, 64); g.rect(32, 54, 64, 20); }
  else if (kind === 'armes') { g.fillStyle = '#fff'; g.moveTo(64, 26); g.lineTo(78, 50); g.lineTo(78, 84); g.lineTo(94, 100); g.lineTo(34, 100); g.lineTo(50, 84); g.lineTo(50, 50); g.closePath(); }
  else if (kind === 'turbo') for (const y of [34, 62]) { g.moveTo(64, y); g.lineTo(98, y + 28); g.lineTo(82, y + 28); g.lineTo(64, y + 14); g.lineTo(46, y + 28); g.lineTo(30, y + 28); g.closePath(); }
  else { g.moveTo(74, 24); g.lineTo(34, 72); g.lineTo(60, 72); g.lineTo(52, 104); g.lineTo(94, 54); g.lineTo(68, 54); g.closePath(); }
  g.fill(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false });
}
const looks = new Map<BonusKind, THREE.SpriteMaterial>(), shown = new Map<number, THREE.Sprite>();

export function drawZone() {
  const g = S.mode === 'menu' ? null : versus.royale;
  wall.visible = !!g && g.zone.r > 1;
  if (g) {
    const jump = Math.abs(zone.r - g.zone.r) > 60; for (const k of ['x', 'z', 'r'] as const) zone[k] = jump ? g.zone[k] : damp(zone[k], g.zone[k], 6, 1 / 60);
    wall.position.set(zone.x, 250, zone.z); wall.scale.set(zone.r, 640, zone.r); (wall.material as THREE.ShaderMaterial).uniforms.time.value = T;
  }
  const seen = new Set<number>();
  for (const b of g ? versus.bonus : []) {
    seen.add(b.id); let s = shown.get(b.id);
    if (!s) { let m = looks.get(b.kind); if (!m) looks.set(b.kind, m = plate(b.kind)); s = new THREE.Sprite(m); s.position.set(b.pos.x, b.pos.y, b.pos.z); scene.add(s); shown.set(b.id, s); }
    s.position.y = b.pos.y + Math.sin(T * 2 + b.id) * 1.5; s.scale.setScalar(Math.max(9, Math.min(26, camera.position.distanceTo(s.position) * 0.035)));
  }
  for (const [id, s] of shown) if (!seen.has(id)) { scene.remove(s); shown.delete(id); }
}
