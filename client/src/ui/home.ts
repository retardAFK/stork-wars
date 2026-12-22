// Accueil en 3D : la ville au loin et, devant, un manège d'oiseaux autour du cadran,
// comme les automates qui défilent sur l'horloge astronomique.
import { BIRDS, type BirdKind } from '@stork-wars/shared';
import * as THREE from 'three';
import { animateBird, makeBird } from '../birds/factory';
import { modelsLoaded, probe, tiles } from '../engine/city';
import { D2R } from '../engine/geo';
import { angleDiff, clamp } from '../engine/math';
import { camera, scene } from '../engine/scene';
import { T, frame } from '../engine/time';
import { player } from '../game/player';
import { S } from '../game/state';
import { dial, setHand, turnSky } from './dial';
import { $ } from './dom';

const FOV = 62, DEPTH = 20, SPAN = 5.2;                         // SPAN : envergure d'un oiseau à l'échelle 1
const STEP = Math.PI * 2 / Object.keys(BIRDS).length;
const still = matchMedia('(prefers-reduced-motion: reduce)');
const stage = new THREE.Group(), carousel = new THREE.Group(); stage.add(carousel); carousel.add(dial); scene.add(stage);
const birds = (Object.keys(BIRDS) as BirdKind[]).map((kind, i) => {
  const bird = makeBird(kind); carousel.add(bird.group);
  return { bird, kind, angle: i * STEP };
});
let turn = -2.6, last = 0;
const perch = $('perch'), go = $<HTMLButtonElement>('go'), load = $('load');

export function hideHome() { stage.visible = false; }
export function renderHome() {
  const dt = clamp(T - last, 0, 0.05); last = T;
  const c = S.arena, a = (still.matches ? 0 : T * 0.06) + 0.6;
  camera.position.set(c.x + Math.sin(a) * 430, 235, c.z + Math.cos(a) * 430);
  camera.fov = FOV; camera.updateProjectionMatrix();
  camera.lookAt(c.x, 45, c.z); camera.updateMatrixWorld();
  probe.position.set(c.x, 260, c.z);

  // Le manège se cale sur l'emplacement #perch de la page, quelle que soit la mise en page
  const box = perch.getBoundingClientRect(), unit = 2 * DEPTH * Math.tan(FOV / 2 * D2R) / innerHeight;
  const r = Math.min(box.width, box.height) / 2 * unit, R = Math.min(r * 0.9, 9);
  stage.visible = r > 0; player.group.visible = false;
  stage.position.copy(camera.position); stage.quaternion.copy(camera.quaternion);
  carousel.position.set((box.x + box.width / 2 - innerWidth / 2) * unit, (innerHeight / 2 - box.y - box.height / 2) * unit, -DEPTH);
  carousel.quaternion.setFromUnitVectors(FRONT, toCamera.copy(carousel.position).negate().normalize());
  dial.scale.setScalar(r);
  if (frame % 600 === 0) setHand();
  if (!still.matches) turnSky(T * 0.03);

  const goal = -birds.find(b => b.kind === S.kind)!.angle;
  turn = still.matches ? goal : turn + angleDiff(goal, turn) * (1 - Math.exp(-4.5 * dt));
  for (const { bird, angle } of birds) {
    const t = angle + turn, front = (Math.cos(t) + 1) / 2;     // 1 devant le cadran, 0 derrière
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
