// Accueil en 3D : la ville au loin et, devant, l'escadrille. L'oiseau choisi vole en tête.
import { BIRDS, type BirdKind } from '@stork-wars/shared';
import * as THREE from 'three';
import { animateBird, makeBird } from '../birds/factory';
import { modelsLoaded, probe, tiles } from '../engine/city';
import { D2R } from '../engine/geo';
import { angleDiff, clamp } from '../engine/math';
import { camera, renderer, scene } from '../engine/scene';
import { T } from '../engine/time';
import { player } from '../game/player';
import { S } from '../game/state';
import { $ } from './dom';

const FOV = 62, DEPTH = 20, SPAN = 5.2;                         // SPAN : envergure d'un oiseau à l'échelle 1
const STEP = Math.PI * 2 / Object.keys(BIRDS).length;
const still = matchMedia('(prefers-reduced-motion: reduce)');
const stage = new THREE.Group(), carousel = new THREE.Group(); stage.add(carousel); scene.add(stage);
const birds = (Object.keys(BIRDS) as BirdKind[]).map((kind, i) => {
  const bird = makeBird(kind); carousel.add(bird.group);
  return { bird, kind, angle: i * STEP };
});
let turn = -2.6, last = 0;
const perch = $('perch'), go = $<HTMLButtonElement>('go'), load = $('load');

// Portraits des boutons d'oiseaux, dessinés avec les vrais modèles. Refaits deux fois, si un modèle arrive après coup.
const studio = new THREE.Scene(), lens = new THREE.PerspectiveCamera(24, 1.6, 0.1, 60), shots = [0, 4, 12];
{
  const key = new THREE.DirectionalLight(0xfff4e0, 2.6); key.position.set(-4, 7, 5);
  studio.add(new THREE.HemisphereLight(0xffffff, 0x8f8a80, 1.6), key);
}
function drawPortraits() {
  const w = 320, h = 200, target = new THREE.WebGLRenderTarget(w, h, { samples: 4 }), px = new Uint8Array(w * h * 4);
  const clear = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha(), before = renderer.getRenderTarget();
  renderer.setClearColor(0, 0);
  for (const { bird, kind } of birds) {
    const out = document.querySelector<HTMLCanvasElement>(`#birds canvas[data-kind=${kind}]`)?.getContext('2d'); if (!out) continue;
    const g = bird.group; g.position.set(0, 0, 0); g.scale.setScalar(1); g.rotation.set(0.2, 2.3, 0.35); studio.add(g); g.updateMatrixWorld(true);
    const ball = new THREE.Box3().setFromObject(g).getBoundingSphere(new THREE.Sphere());
    lens.position.copy(ball.center).add(new THREE.Vector3(0, 0.32, 1).setLength(ball.radius * 2.8)); lens.lookAt(ball.center);
    renderer.setRenderTarget(target); renderer.clear(); renderer.render(studio, lens);
    renderer.readRenderTargetPixels(target, 0, 0, w, h, px);
    const img = out.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = ((h - 1 - y) * w + x) * 4, o = (y * w + x) * 4, a = px[i + 3] / 255;
      for (let k = 0; k < 3; k++) img.data[o + k] = a && 255 * (px[i + k] / 255 / a) ** (1 / 2.2);   // linéaire vers écran
      img.data[o + 3] = px[i + 3];
    }
    out.putImageData(img, 0, 0); carousel.add(g);
  }
  renderer.setRenderTarget(before); renderer.setClearColor(clear, alpha); target.dispose();
}

export function hideHome() { stage.visible = false; }
export function renderHome() {
  const dt = clamp(T - last, 0, 0.05); last = T;
  if (T >= shots[0]) { shots.shift(); drawPortraits(); }
  const c = S.arena, a = (still.matches ? 0 : T * 0.06) + 0.6;
  camera.position.set(c.x + Math.sin(a) * 430, 235, c.z + Math.cos(a) * 430);
  camera.fov = FOV; camera.updateProjectionMatrix();
  camera.lookAt(c.x, 45, c.z); camera.updateMatrixWorld();
  probe.position.set(c.x, 260, c.z);

  // L'escadrille se cale sur l'emplacement #perch de la page, quelle que soit la mise en page
  const box = perch.getBoundingClientRect(), unit = 2 * DEPTH * Math.tan(FOV / 2 * D2R) / innerHeight;
  const r = Math.min(box.width, box.height) / 2 * unit, R = Math.min(r * 0.9, 9);
  stage.visible = r > 0; player.group.visible = false;
  stage.position.copy(camera.position); stage.quaternion.copy(camera.quaternion);
  carousel.position.set((box.x + box.width / 2 - innerWidth / 2) * unit, (innerHeight / 2 - box.y - box.height / 2) * unit, -DEPTH);
  carousel.quaternion.setFromUnitVectors(FRONT, toCamera.copy(carousel.position).negate().normalize());

  const goal = -birds.find(b => b.kind === S.kind)!.angle;
  turn = still.matches ? goal : turn + angleDiff(goal, turn) * (1 - Math.exp(-4.5 * dt));
  for (const { bird, angle } of birds) {
    const t = angle + turn, front = (Math.cos(t) + 1) / 2;     // 1 en tête, 0 au fond
    const near = (DEPTH - R) / DEPTH;
    bird.group.position.set(Math.sin(t) * R * 0.8, (1 - front) * r * 0.7, Math.cos(t) * R);
    bird.group.scale.setScalar(2.1 * r / SPAN * (0.5 + (near - 0.5) * front));
    bird.group.rotation.set(0.2, Math.PI - 0.62 + t + (still.matches ? 0 : Math.sin(T * 0.5) * 0.12), -0.08);
    animateBird(bird, still.matches ? 0 : dt, 0.45, 0, false);
  }

  const ready = modelsLoaded > 0 && (modelsLoaded > 12 || tiles.loadProgress >= 1 || T > 12);
  go.disabled = !ready;
  if (ready) load.textContent = tiles.loadProgress < 1 ? `Affinage de la ville : ${Math.round(tiles.loadProgress * 100)} %` : 'La ville est prête';
}
const FRONT = new THREE.Vector3(0, 0, 1), toCamera = new THREE.Vector3();
