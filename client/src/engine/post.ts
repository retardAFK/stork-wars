// Affichage final, avec un halo autour de ce qui brille. Le halo demande une passe de plus :
// il est absent sur téléphone et en qualité fluide, et la qualité automatique peut le couper.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { camera, renderer, scene } from './scene';

let composer: EffectComposer | null = null, wanted = false;
/** Couleurs lumineuses : au-delà de 1, donc prises dans le halo quand il est actif */
export const HOT = 2.2;
export function setHalo(on: boolean) {
  wanted = on;
  if (!on && composer) { composer.passes.forEach(p => p.dispose()); composer.dispose(); composer = null; }
}
export const halo = () => wanted;
const size = new THREE.Vector2();
export function present() {
  if (!wanted) return renderer.render(scene, camera);
  if (!composer) {
    renderer.getDrawingBufferSize(size);
    composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 }));
    composer.setPixelRatio(1);
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(new UnrealBloomPass(size.clone(), 0.42, 0.55, 1.02));
    composer.addPass(new OutputPass());
  }
  renderer.getDrawingBufferSize(size);
  const t = composer.renderTarget1;
  if (t.width !== size.x || t.height !== size.y) composer.setSize(size.x, size.y);
  composer.render();
}
