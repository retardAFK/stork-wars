// Modèles d'oiseaux faits dans Blender (tools/birds) : chargés une fois, partagés par tous les oiseaux du même genre
import { type BirdKind } from '@stork-wars/shared';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { V } from '../engine/math';

export type Species = BirdKind | 'corbeau' | 'vautour';
type PartName = 'corps' | 'aile' | 'aile_bout' | 'pattes';
export interface Model {
  parts: Record<PartName, { geometry: THREE.BufferGeometry; at: THREE.Vector3 }>;
  /** Tuyère droite dans le repère du corps, bout de l'aile dans celui de la main */
  jet: THREE.Vector3; tip: THREE.Vector3; map: THREE.Texture; mask: THREE.Texture;
}
const loader = new GLTFLoader(), cache = new Map<Species, { model?: Model; promise: Promise<Model> }>();

/** Normales adoucies, sans lesquelles le contour s'ouvrirait aux arêtes vives */
function soften(g: THREE.BufferGeometry) {
  const p = g.attributes.position, n = g.attributes.normal, sums = new Map<string, THREE.Vector3>(), keys: string[] = [];
  for (let i = 0; i < p.count; i++) {
    const k = `${Math.round(p.getX(i) * 4e3)},${Math.round(p.getY(i) * 4e3)},${Math.round(p.getZ(i) * 4e3)}`; keys.push(k);
    const s = sums.get(k) ?? V(); if (!sums.has(k)) sums.set(k, s);
    s.x += n.getX(i); s.y += n.getY(i); s.z += n.getZ(i);
  }
  const soft = new Float32Array(p.count * 3); keys.forEach((k, i) => sums.get(k)!.clone().normalize().toArray(soft, i * 3));
  g.setAttribute('soft', new THREE.BufferAttribute(soft, 3)); return g;
}
async function load(kind: Species, tries = 3): Promise<Model> {
  try {
    const { scene } = await loader.loadAsync(`${import.meta.env.BASE_URL}birds/${kind}.glb`);
    const get = (n: string) => scene.getObjectByName(n)!, part = (n: PartName) => { const m = get(n) as THREE.Mesh; return { geometry: soften(m.geometry), at: m.position.clone() }; };
    const mat = (get('corps') as THREE.Mesh).material as THREE.MeshStandardMaterial;
    const map = mat.map!, mask = mat.emissiveMap!; mask.colorSpace = THREE.NoColorSpace; mask.needsUpdate = true; map.anisotropy = 4;
    return { parts: { corps: part('corps'), aile: part('aile'), aile_bout: part('aile_bout'), pattes: part('pattes') }, jet: get('jet').position.clone(), tip: get('bout').position.clone(), map, mask };
  } catch (e) {
    if (tries <= 1) throw e;
    await new Promise(r => setTimeout(r, 1500)); return load(kind, tries - 1);
  }
}
/** Appelle `use` avec le modèle : tout de suite s'il est déjà là, sinon à son arrivée */
export function withModel(kind: Species, use: (m: Model) => void) {
  let c = cache.get(kind);
  if (!c) {
    const promise = load(kind); c = { promise }; cache.set(kind, c); const entry = c;
    promise.then(m => { entry.model = m; }, e => { cache.delete(kind); console.warn(`Oiseau « ${kind} » impossible à charger`, e); });
  }
  if (c.model) use(c.model); else c.promise.then(use, () => {});
}
export const modelReady = (kind: Species) => !!cache.get(kind)?.model;
