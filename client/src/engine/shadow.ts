// Ombre de l'oiseau sur la ville. Sa silhouette, vue du soleil, est dessinée dans une petite image
// que la matière de la ville (city.ts) projette sur les toits et les rues.
import * as THREE from 'three';
import { renderer } from './scene';

/** Calque des oiseaux qui portent une ombre */
export const SHADOW_LAYER = 1;
const HALF = 6.5, BACK = 20;
// Lumière plus verticale que le soleil, pour que l'ombre reste dans le champ et renseigne sur l'altitude
const RAY = new THREE.Vector3(0.24, -1, -0.34).normalize();
const target = new THREE.WebGLRenderTarget(128, 128, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
const cam = new THREE.OrthographicCamera(-HALF, HALF, HALF, -HALF, 0, BACK * 2); cam.layers.set(SHADOW_LAYER);
/** Position dans l'image (x, y de 0 à 1) et distance sous l'oiseau (z, en mètres) */
export const birdShadow = { uShadow: { value: target.texture }, uShadowMatrix: { value: new THREE.Matrix4() }, uShadowOn: { value: 0 } };
const TO_UV = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, BACK, 0, 0, 0, 0, 1);

// Scène à part qui montre l'oiseau en noir, sans le retirer de la scène principale
const stage = new THREE.Scene(); stage.overrideMaterial = new THREE.MeshBasicMaterial({ color: 0, side: THREE.DoubleSide, fog: false });
const clear = new THREE.Color(), look = new THREE.Vector3();
export function drawShadow(bird: THREE.Object3D, strength: number) {
  birdShadow.uShadowOn.value = strength; if (!strength) return;
  cam.position.copy(bird.position).addScaledVector(RAY, -BACK);
  cam.up.set(0, 0, -1); cam.lookAt(look.copy(bird.position)); cam.updateMatrixWorld();
  birdShadow.uShadowMatrix.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).premultiply(TO_UV);
  const before = renderer.getRenderTarget(), alpha = renderer.getClearAlpha(); renderer.getClearColor(clear);
  renderer.setClearColor(0, 0); renderer.setRenderTarget(target); renderer.clear();
  stage.children = [bird]; renderer.render(stage, cam); stage.children = [];
  renderer.setRenderTarget(before); renderer.setClearColor(clear, alpha);
}
export const castShadow = (o: THREE.Object3D) => o.traverse(c => { if (c instanceof THREE.Mesh) c.layers.enable(SHADOW_LAYER); });
