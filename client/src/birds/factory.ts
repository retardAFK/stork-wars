import * as THREE from 'three';
import { withModel, type Species } from './models';
import { GLOW } from './palette';
import { makeToon } from './toon';
import { glowSprite } from '../effects/glow';
import { V } from '../engine/math';

export type Bird = ReturnType<typeof makeBird>;
/** Crée un oiseau tout de suite ; ses morceaux s'y accrochent dès que le modèle est chargé. `ace` : as ennemi. */
export function makeBird(kind: Species, ace = false) {
  const group = new THREE.Group(); group.rotation.order = 'YXZ';
  const toon = makeToon(ace), legs = new THREE.Group(), body = new THREE.Group(); group.add(body, legs);
  // Ailes en deux segments : l'aile gauche est la droite, retournée
  const wings = [-1, 1].map(s => {
    const side = new THREE.Group(), inner = new THREE.Group(), outer = new THREE.Group();
    side.scale.x = s; group.add(side); side.add(inner); inner.add(outer); return { side, inner, outer };
  });
  const glow = ace ? GLOW.ace : GLOW[kind], jets = [-1, 1].map(() => { const j = glowSprite(glow, 0.5, 0); group.add(j); return j; });
  const bird = { group, wings, legs, jets, kind, toon, glow, tip: V(1.2, 0, 0.3), phase: Math.random() * 6, onReady: null as (() => void) | null };
  withModel(kind, m => {
    const { corps, aile, aile_bout, pattes } = m.parts;
    toon.body.uniforms.map.value = m.map; toon.body.uniforms.mask.value = m.mask;
    const hang = (parent: THREE.Object3D, g: THREE.BufferGeometry) => { for (const mat of [toon.body, toon.line]) parent.add(new THREE.Mesh(g, mat)); };
    hang(body, corps.geometry); legs.position.copy(pattes.at); hang(legs, pattes.geometry);
    wings.forEach((w, i) => {
      w.side.position.copy(aile.at); if (!i) w.side.position.x *= -1;
      w.outer.position.copy(aile_bout.at); hang(w.inner, aile.geometry); hang(w.outer, aile_bout.geometry);
    });
    jets.forEach((j, i) => { j.position.copy(m.jet); if (!i) j.position.x *= -1; });
    bird.tip.copy(m.tip); bird.onReady?.();
  });
  return bird;
}
/** Position du bout d'une aile dans le monde ; les matrices de l'oiseau doivent être à jour */
export const wingTip = (b: Bird, side: 0 | 1, out: THREE.Vector3) => b.wings[side].outer.localToWorld(out.copy(b.tip));
/** Libère ce qui n'appartient qu'à cet oiseau ; la forme et les textures restent partagées */
export function disposeBird(b: Bird) { b.onReady = null; b.group.removeFromParent(); b.toon.dispose(); for (const j of b.jets) j.material.dispose(); }

export function animateBird(b: Bird, dt: number, flap: number, dive: number, boost: boolean) {
  b.phase += dt * Math.PI * 2 * (flap > 0.5 ? 2.2 : 1.1) * (b.kind === 'cigogne' || b.kind === 'vautour' ? 0.8 : b.kind === 'coq' ? 1.25 : 1);
  const s = Math.sin(b.phase), s2 = Math.sin(b.phase - 0.9), amp = 0.12 + flap * 0.48;
  for (const w of b.wings) {
    w.inner.rotation.set(0, -dive * 0.6, (s * amp + 0.08) * (1 - dive * 0.8));
    w.outer.rotation.set(0, -dive * 0.85, (s2 * amp * 0.9 + 0.05) * (1 - dive * 0.8));
  }
  for (const j of b.jets) { j.material.opacity = boost ? 0.95 : 0.25; j.scale.setScalar(boost ? 0.9 + Math.random() * 0.5 : 0.35); }
}
