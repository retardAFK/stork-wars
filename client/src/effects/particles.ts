import * as THREE from 'three';
import { boom } from './audio';
import { D2R } from '../engine/geo';
import { V, rv } from '../engine/math';
import { camera, renderer, scene } from '../engine/scene';
import { S } from '../game/state';

interface ParticleOptions { grow?: number; drag?: number; g?: number; a?: number }
function particleSystem(max: number, additive: boolean, order: number) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(max * 3), col = new Float32Array(max * 3), size = new Float32Array(max), alpha = new Float32Array(max);
  for (const [n, a, s] of [['position', pos, 3], ['color', col, 3], ['size', size, 1], ['alpha', alpha, 1]] as const) geo.setAttribute(n, new THREE.BufferAttribute(a, s).setUsage(THREE.DynamicDrawUsage));
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { scale: { value: 500 } },
    vertexShader: `attribute float size, alpha; attribute vec3 color; uniform float scale; varying vec3 vc; varying float va;
      void main(){ vc=color; va=alpha; vec4 mv=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv; gl_PointSize=min(size*scale/max(1.,-mv.z), 400.); }`,
    fragmentShader: `varying vec3 vc; varying float va; void main(){ float d=length(gl_PointCoord-.5); if(d>.5) discard; gl_FragColor=vec4(vc, va*smoothstep(.5,.05,d)); }` });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = order; scene.add(pts);
  const P = Array.from({ length: max }, () => ({ life: 0, max: 1, v: V(), p: V(), s: 1, grow: 0, drag: 0, g: 0, a: 1 }));
  let next = 0; const c = new THREE.Color();
  return {
    spawn(p: THREE.Vector3, v: THREE.Vector3, color: number, s: number, life: number, { grow = 0, drag = 0, g = 0, a = 1 }: ParticleOptions = {}) {
      const i = next; next = (next + 1) % max; const q = P[i];
      q.p.copy(p); q.v.copy(v); q.life = q.max = life; q.s = s; q.grow = grow; q.drag = drag; q.g = g; q.a = a;
      c.setHex(color); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    },
    update(dt: number) {
      for (let i = 0; i < max; i++) {
        const q = P[i];
        if (q.life <= 0) { alpha[i] = 0; size[i] = 0; continue; }
        q.life -= dt; q.v.multiplyScalar(Math.exp(-q.drag * dt)); q.v.y -= q.g * dt; q.p.addScaledVector(q.v, dt);
        pos[i * 3] = q.p.x; pos[i * 3 + 1] = q.p.y; pos[i * 3 + 2] = q.p.z;
        const k = Math.max(0, q.life / q.max); alpha[i] = k * q.a; size[i] = q.s * (1 + q.grow * (1 - k));
      }
      for (const n of ['position', 'color', 'size', 'alpha']) geo.attributes[n].needsUpdate = true;
      mat.uniforms.scale.value = renderer.domElement.height / 2 / Math.tan(camera.fov * D2R / 2);
    },
    clear() { P.forEach(q => q.life = 0); },
  };
}
export const fire = particleSystem(2600, true, 2), smoke = particleSystem(1400, false, 1);

export function sparks(p: THREE.Vector3, n = 10, speed = 40) { for (let i = 0; i < n; i++) fire.spawn(p, rv(speed), i % 3 ? 0xffc36b : 0xffffff, 0.7, 0.2 + Math.random() * 0.3, { drag: 3, g: 12 }); }
export function explode(p: THREE.Vector3, scale = 1) {
  fire.spawn(p, V(), 0xfff2c8, 16 * scale, 0.22, { grow: 0.8 });
  for (let i = 0; i < 38; i++) fire.spawn(p, rv(26 * scale), [0xff7a1a, 0xffb23d, 0xff4a12][i % 3], 3.2 * scale, 0.35 + Math.random() * 0.55, { drag: 2.5, grow: 1 });
  for (let i = 0; i < 30; i++) fire.spawn(p, rv(80 * scale), 0xffe3a0, 0.8, 0.5 + Math.random() * 0.8, { drag: 1, g: 22 });
  for (let i = 0; i < 16; i++) smoke.spawn(p, rv(14 * scale), 0x6b6661, 3.5 * scale, 1.4 + Math.random(), { drag: 1.5, grow: 2, a: 0.45 });
  boom(p.distanceTo(S.pos));
}
