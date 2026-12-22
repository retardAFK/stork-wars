import { type BirdKind } from '@stork-wars/shared';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PALETTE, type PaletteName } from './palette';
import { glowSprite } from '../effects/glow';
import { V } from '../engine/math';
import { HOT } from '../engine/post';
import { envMap, onMood } from '../engine/mood';

type MatName = 'armor' | 'dark' | 'accent' | 'glow';
type BirdMaterials = Record<MatName, THREE.Material> & { color: number };
const matCache = new Map<PaletteName, BirdMaterials>();
export function materials(name: PaletteName): BirdMaterials {
  const cached = matCache.get(name);
  if (cached) return cached;
  const [armor, dark, accent, glow] = PALETTE[name];
  const metal = (color: number, rough: number, m = 0.7) => new THREE.MeshStandardMaterial({ color, metalness: m, roughness: rough, envMap, envMapIntensity: 1.15, flatShading: true, side: THREE.DoubleSide, fog: false });
  const out = { armor: metal(armor, 0.36, 0.55), dark: metal(dark, 0.3, 0.85), accent: metal(accent, 0.25, 0.9), glow: new THREE.MeshBasicMaterial({ color: new THREE.Color(glow).multiplyScalar(HOT), fog: false }), color: glow };
  onMood(() => { for (const m of [out.armor, out.dark, out.accent]) m.envMap = envMap; });
  matCache.set(name, out); return out;
}
function bladeGeo(len: number, wid: number, skew = 0) {
  const s = new THREE.Shape();
  s.moveTo(-wid / 2, 0); s.lineTo(wid / 2, 0); s.lineTo(wid * 0.34 + skew * 0.6, len * 0.72); s.lineTo(skew, len); s.lineTo(-wid * 0.42 + skew * 0.5, len * 0.68); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.018, bevelEnabled: false }); g.rotateX(Math.PI / 2); return g; // la lame part vers l'arrière (+z)
}
export const dummy = new THREE.Object3D();
function builder() {
  const bins: Partial<Record<MatName, THREE.BufferGeometry[]>> = {};
  const add = (geo: THREE.BufferGeometry, mat: MatName, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    dummy.position.set(x, y, z); dummy.rotation.set(rx, ry, rz); dummy.scale.set(sx, sy, sz); dummy.updateMatrix();
    g.applyMatrix4(dummy.matrix); (bins[mat] ||= []).push(g);
  };
  const bake = (parent: THREE.Object3D, M: BirdMaterials) => { for (const [mat, list] of Object.entries(bins) as [MatName, THREE.BufferGeometry[]][]) parent.add(new THREE.Mesh(mergeGeometries(list), M[mat])); };
  return { add, bake };
}
const G = {
  ico: new THREE.IcosahedronGeometry(1, 1), ball: new THREE.SphereGeometry(1, 10, 8), box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 8), cone: new THREE.ConeGeometry(1, 1, 8), ring: new THREE.TorusGeometry(1, 0.22, 6, 14),
};
export type Bird = ReturnType<typeof makeBird>;
export function makeBird(kind: BirdKind, paletteName: PaletteName = kind) {
  const M = materials(paletteName), g = new THREE.Group(); g.rotation.order = 'YXZ';
  const K = {
    cigogne: { span1: 1.05, span2: 1.25, chord: 0.72, body: [0.34, 0.3, 0.78], neck: 0.75, sweep: 0 },
    faucon: { span1: 0.82, span2: 1.2, chord: 0.62, body: [0.33, 0.29, 0.7], neck: 0.18, sweep: 0.34 },
    chouette: { span1: 0.9, span2: 0.95, chord: 0.95, body: [0.42, 0.38, 0.62], neck: 0.06, sweep: -0.05 },
  }[kind];
  const [bx, by, bz] = K.body;

  // Corps : coque facettée, plaques, réacteur
  const body = builder();
  body.add(G.ico, 'armor', 0, 0, 0, 0, 0, 0, bx, by, bz);
  body.add(G.ico, 'dark', 0, -by * 0.45, 0.05, 0, 0, 0, bx * 0.86, by * 0.7, bz * 0.9);
  for (let i = 0; i < 4; i++) body.add(G.box, i % 2 ? 'dark' : 'armor', 0, by * (0.92 - i * 0.07), -0.22 + i * 0.22, 0.12, 0, 0, bx * (0.9 - i * 0.12), 0.05, 0.2);
  for (const s of [-1, 1]) {
    body.add(G.box, 'accent', s * bx * 0.93, 0.03, -0.08, 0, s * 0.1, s * -0.5, 0.05, 0.14, bz * 0.95);
    body.add(G.cyl, 'dark', s * bx * 0.55, by * 0.25, bz * 0.72, Math.PI / 2, 0, 0, 0.085, 0.36, 0.085);
    body.add(G.ring, 'accent', s * bx * 0.55, by * 0.25, bz * 0.92, 0, 0, 0, 0.085, 0.085, 0.09);
  }
  body.add(G.ring, 'accent', 0, -by * 0.1, -bz * 0.72, 0, 0, 0, bx * 0.5, by * 0.5, 0.2);
  body.add(G.ball, 'glow', 0, -by * 0.55, -bz * 0.55, 0, 0, 0, 0.09, 0.09, 0.09);
  // Queue en éventail de lames
  const tn = kind === 'faucon' ? 5 : 7, spread = kind === 'faucon' ? 0.5 : kind === 'chouette' ? 0.95 : 0.7;
  for (let i = 0; i < tn; i++) {
    const a = (i / (tn - 1) - 0.5) * spread;
    body.add(bladeGeo(kind === 'faucon' ? 0.95 : 0.7, 0.17), i % 2 ? 'dark' : 'armor', a * 0.22, 0.02 + (i % 2) * 0.012, bz * 0.7, -0.05, a, 0);
  }
  body.bake(g, M);

  // Tête
  const head = new THREE.Group(); head.position.set(0, by * 0.35, -bz * 0.82); g.add(head);
  const h = builder();
  const hz = -K.neck;
  for (let i = 0; i <= Math.round(K.neck / 0.13); i++) {
    const t = i / Math.max(1, Math.round(K.neck / 0.13));
    h.add(G.cyl, 'dark', 0, t * 0.06, hz * t, Math.PI / 2, 0, 0, 0.09 - t * 0.025, 0.14, 0.09 - t * 0.025);
    h.add(G.ring, i % 2 ? 'accent' : 'armor', 0, t * 0.06, hz * t - 0.04, 0, 0, 0, 0.1 - t * 0.025, 0.1 - t * 0.025, 0.11);
  }
  const hy = 0.08, hzz = hz - 0.12;
  const eyes: THREE.Vector3[] = [];
  if (kind === 'chouette') {
    h.add(G.ico, 'armor', 0, hy + 0.03, hzz, 0, 0, 0, 0.33, 0.27, 0.24);
    for (const s of [-1, 1]) {
      h.add(G.ring, 'accent', s * 0.13, hy + 0.04, hzz - 0.22, 0, s * 0.18, 0, 0.115, 0.115, 0.14);
      h.add(G.cyl, 'dark', s * 0.13, hy + 0.04, hzz - 0.2, Math.PI / 2, 0, 0, 0.11, 0.03, 0.11);
      h.add(G.ball, 'glow', s * 0.13, hy + 0.04, hzz - 0.225, 0, 0, 0, 0.062, 0.062, 0.035);
      h.add(G.cone, 'dark', s * 0.2, hy + 0.29, hzz, -0.15, 0, s * -0.5, 0.065, 0.22, 0.04);
      eyes.push(V(s * 0.13, hy + 0.04, hzz - 0.27));
    }
    h.add(G.cone, 'accent', 0, hy - 0.06, hzz - 0.25, -Math.PI / 2 - 0.7, 0, 0, 0.055, 0.17, 0.055);
  } else {
    h.add(G.ico, 'armor', 0, hy, hzz, 0, 0, 0, 0.15, 0.15, 0.22);
    h.add(G.box, 'dark', 0, hy + 0.11, hzz + 0.02, 0.12, 0, 0, 0.1, 0.05, 0.3);
    if (kind === 'cigogne') {
      h.add(G.cone, 'accent', 0, hy - 0.02, hzz - 0.55, -Math.PI / 2, 0, 0, 0.062, 0.78, 0.055);
      h.add(G.box, 'dark', 0, hy - 0.02, hzz - 0.42, 0, 0, 0, 0.012, 0.012, 0.5);
    } else {
      h.add(G.cone, 'accent', 0, hy - 0.02, hzz - 0.27, -Math.PI / 2, 0, 0, 0.09, 0.24, 0.08);
      h.add(G.cone, 'dark', 0, hy - 0.08, hzz - 0.37, Math.PI + 0.25, 0, 0, 0.04, 0.11, 0.04);
    }
    for (const s of [-1, 1]) {
      h.add(G.ball, 'glow', s * 0.125, hy + 0.035, hzz - 0.08, 0, 0, 0, 0.042, 0.042, 0.055);
      eyes.push(V(s * 0.15, hy + 0.035, hzz - 0.08));
    }
  }
  h.bake(head, M);
  eyes.forEach(p => { const s = glowSprite(M.color, 0.32, 0.9); s.position.copy(p); head.add(s); });

  // Ailes : deux segments, chaque plume est une lame de métal
  const wings = [-1, 1].map(s => {
    const side = new THREE.Group(); side.scale.x = s; side.position.set(s * bx * 0.8, by * 0.3, -0.12); g.add(side);
    const inner = new THREE.Group(); side.add(inner);
    const a = builder(), c = K.chord, L1 = K.span1;
    a.add(G.cyl, 'accent', L1 / 2, 0, -0.16 + K.sweep * 0.2, 0, -K.sweep * 0.4, Math.PI / 2, 0.055, L1, 0.055);
    a.add(G.box, 'armor', L1 / 2, 0.02, -0.04 + K.sweep * 0.2, 0, -K.sweep * 0.4, 0, L1, 0.05, c * 0.34);
    a.add(G.ball, 'dark', 0, 0, -0.14, 0, 0, 0, 0.11, 0.09, 0.11);
    for (let i = 0; i < 6; i++) {
      const x = 0.1 + i * (L1 - 0.1) / 6 + 0.07;
      a.add(bladeGeo(c * (0.72 + i * 0.03), L1 / 4.6), i % 2 ? 'armor' : 'dark', x, -0.015 - i % 2 * 0.012, x / L1 * K.sweep * 0.4, 0.04, 0.05 * i, 0);
      a.add(bladeGeo(c * 0.34, L1 / 5.2), 'armor', x, 0.04, -0.02 + x / L1 * K.sweep * 0.4, -0.04, 0.04 * i, 0);
    }
    a.bake(inner, M);
    const outer = new THREE.Group(); outer.position.set(L1, 0, -0.16 + K.sweep * 0.4); inner.add(outer);
    const b = builder(), L2 = K.span2;
    b.add(G.ball, 'accent', 0, 0, 0, 0, 0, 0, 0.085, 0.075, 0.085);
    b.add(G.cyl, 'accent', L2 * 0.28, 0, L2 * 0.28 * K.sweep * 0.8, 0, -Math.atan(K.sweep * 0.8), Math.PI / 2, 0.04, L2 * 0.56, 0.04);
    b.add(G.box, 'armor', L2 * 0.24, 0.02, 0.1 + L2 * 0.2 * K.sweep * 0.8, 0, -Math.atan(K.sweep * 0.8), 0, L2 * 0.48, 0.04, c * 0.28);
    const n = 8;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), x = L2 * 0.05 + t * L2 * 0.52;
      const ang = kind === 'faucon' ? 0.35 + t * 1.05 : kind === 'chouette' ? 0.15 + t * 1.05 : 0.12 + t * 1.25;
      const len = L2 * (kind === 'faucon' ? 0.5 + t * 0.22 : kind === 'chouette' ? 0.55 + 0.1 * Math.sin(t * Math.PI) : 0.52 + t * 0.14);
      b.add(bladeGeo(len, kind === 'chouette' ? 0.2 : 0.14, 0.02), i % 2 ? 'dark' : (kind === 'cigogne' ? 'dark' : 'armor'), x, -0.02 - i * 0.004, 0.05 + x * K.sweep * 0.8, 0.03, ang, 0);
    }
    b.add(G.ball, 'glow', L2 * 0.56, 0, 0.02 + L2 * 0.56 * K.sweep * 0.8, 0, 0, 0, 0.035, 0.03, 0.035);
    b.bake(outer, M);
    return { side, inner, outer };
  });

  // Pattes et serres
  const legs = new THREE.Group(); legs.position.set(0, -by * 0.7, 0.2); g.add(legs);
  const l = builder(), len = kind === 'cigogne' ? 0.82 : 0.34;
  for (const s of [-1, 1]) {
    l.add(G.cyl, 'accent', s * 0.11, 0, len / 2, Math.PI / 2, 0, 0, 0.026, len, 0.026);
    l.add(G.cyl, 'dark', s * 0.11, 0, len * 0.25, Math.PI / 2, 0, 0, 0.048, len * 0.4, 0.048);
    const claw = kind === 'cigogne' ? 0.1 : 0.17;
    for (const a of [-0.55, 0, 0.55]) l.add(G.cone, 'dark', s * 0.11 + Math.sin(a) * claw * 0.6, -0.04, len + Math.cos(a) * claw * 0.4, Math.PI / 2 + 0.6, 0, -a, 0.022, claw, 0.022);
  }
  l.bake(legs, M);

  // Flammes des réacteurs
  const jets = [-1, 1].map(s => { const j = glowSprite(M.color, 0.5, 0); j.position.set(s * bx * 0.55, by * 0.25, bz * 1.02); g.add(j); return j; });
  return { group: g, wings, head, legs, jets, kind, tip: V(K.span2 * 0.98, 0, 0.3 + K.sweep), phase: Math.random() * 6 };
}
/** Position du bout d'une aile dans le monde ; les matrices de l'oiseau doivent être à jour */
export const wingTip = (b: Bird, side: 0 | 1, out: THREE.Vector3) => b.wings[side].outer.localToWorld(out.copy(b.tip));
export function animateBird(b: Bird, dt: number, flap: number, dive: number, boost: boolean) {
  b.phase += dt * Math.PI * 2 * (flap > 0.5 ? 2.2 : 1.1) * (b.kind === 'cigogne' ? 0.8 : 1);
  const s = Math.sin(b.phase), s2 = Math.sin(b.phase - 0.9), amp = 0.12 + flap * 0.48;
  for (const w of b.wings) {
    w.inner.rotation.set(0, -dive * 0.6, (s * amp + 0.08) * (1 - dive * 0.8));
    w.outer.rotation.set(0, -dive * 0.85, (s2 * amp * 0.9 + 0.05) * (1 - dive * 0.8));
  }
  for (const j of b.jets) { j.material.opacity = boost ? 0.95 : 0.25; j.scale.setScalar(boost ? 0.9 + Math.random() * 0.5 : 0.35); }
}
