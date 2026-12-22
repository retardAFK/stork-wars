import * as THREE from 'three';
import { boom } from './audio';
import { clearShouts, shout, updateShouts } from './comic';
import { D2R } from '../engine/geo';
import { V, rv } from '../engine/math';
import { smokeLight } from '../engine/mood';
import { camera, renderer, scene } from '../engine/scene';
import { S } from '../game/state';

// Bruit doux pour découper les fumées
const puffTex = (() => {
  const n = 64, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d')!;
  g.fillStyle = '#808080'; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 90; i++) {
    const x = Math.random() * n, y = Math.random() * n, r = 4 + Math.random() * 12, l = Math.random() < 0.5 ? 0 : 255, m = g.createRadialGradient(x, y, 0, x, y, r);
    m.addColorStop(0, `rgba(${l},${l},${l},.42)`); m.addColorStop(1, `rgba(${l},${l},${l},0)`); g.fillStyle = m; g.fillRect(0, 0, n, n);
  }
  return new THREE.CanvasTexture(c);
})();
interface ParticleOptions { grow?: number; drag?: number; g?: number; a?: number }
function particleSystem(max: number, additive: boolean, order: number) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(max * 3), col = new Float32Array(max * 3), size = new Float32Array(max), alpha = new Float32Array(max);
  for (const [n, a, s] of [['position', pos, 3], ['color', col, 3], ['size', size, 1], ['alpha', alpha, 1]] as const) geo.setAttribute(n, new THREE.BufferAttribute(a, s).setUsage(THREE.DynamicDrawUsage));
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { scale: { value: 500 }, puff: { value: puffTex }, light: smokeLight },
    vertexShader: `attribute float size, alpha; attribute vec3 color; uniform float scale; varying vec3 vc; varying float va; varying vec2 vr;
      void main(){ vc=color; va=alpha; float r=float(gl_VertexID)*2.4; vr=vec2(cos(r),sin(r));
        vec4 mv=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv; gl_PointSize=min(size*scale/max(1.,-mv.z), 400.);
        ${additive ? '' : 'va*=smoothstep(5., 18., -mv.z);   // la fumée s\'efface devant la caméra'}
      }`,
    // feu : disque lumineux ; fumée : volute de BD, en deux tons et cernée d'encre
    fragmentShader: `uniform sampler2D puff; uniform vec3 light; varying vec3 vc; varying float va; varying vec2 vr;
      void main(){ vec2 q=gl_PointCoord-.5; float d=length(q); if(d>.5) discard;
        ${additive ? 'gl_FragColor=vec4(vc*1.5, va*smoothstep(.5,.05,d));'
          : `float n=texture2D(puff, mat2(vr.x,vr.y,-vr.y,vr.x)*q*.9+.5).r, e=.44-d-(.5-n)*.3; if(e<0.) discard;
            vec3 c=vc*mix(light, vec3(1.), step(vc.b*4., vc.r)); c*=q.y-q.x*.4+(.5-n)*.5>.07?.62:1.;   // deux tons, ombre dessous
            gl_FragColor=vec4(mix(vec3(.01,.008,.014), c, smoothstep(.02,.045,e)), min(1., va*1.7));`}
        #include <colorspace_fragment>
      }` });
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

/** Étincelles : traits étirés dans le sens de leur vitesse, dessinés en un seul appel */
export const streaks = (() => {
  const max = 700, geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0]), 3)); geo.setIndex([0, 1, 2, 1, 3, 2]);
  const at = new Float32Array(max * 3), vel = new Float32Array(max * 3), tint = new Float32Array(max * 4);
  for (const [n, a, s] of [['at', at, 3], ['vel', vel, 3], ['tint', tint, 4]] as const) geo.setAttribute(n, new THREE.InstancedBufferAttribute(a, s).setUsage(THREE.DynamicDrawUsage));
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `attribute vec3 at, vel; attribute vec4 tint; varying vec4 vt; varying vec2 vq;
      void main(){ vt=tint; vq=position.xy; vec4 a=viewMatrix*vec4(at,1.), b=viewMatrix*vec4(at-vel*.045,1.);
        vec2 d=b.xy-a.xy; float l=length(d); d=l>1e-4?d/l:vec2(0.,1.); float w=max(.07, -a.z*.0011);
        vec4 p=mix(a,b,position.y); p.xy+=vec2(-d.y,d.x)*position.x*w; gl_Position=projectionMatrix*p; }`,
    fragmentShader: `varying vec4 vt; varying vec2 vq; void main(){ gl_FragColor=vec4(vt.rgb*2.2, vt.a*(1.-abs(vq.x))*(1.-vq.y));
      #include <colorspace_fragment>
    }` });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 2; scene.add(mesh);
  const P: { p: THREE.Vector3; v: THREE.Vector3; life: number; max: number; g: number; drag: number; c: THREE.Color }[] = [];
  return {
    spawn(p: THREE.Vector3, v: THREE.Vector3, color: number, life: number, { g = 25, drag = 1.2 }: ParticleOptions = {}) {
      if (P.length >= max) P.shift();
      P.push({ p: p.clone(), v, life, max: life, g, drag, c: new THREE.Color(color) });
    },
    update(dt: number) {
      for (let i = P.length - 1; i >= 0; i--) if ((P[i].life -= dt) <= 0) { P[i] = P[P.length - 1]; P.pop(); }
      P.forEach((q, i) => {
        q.v.multiplyScalar(Math.exp(-q.drag * dt)); q.v.y -= q.g * dt; q.p.addScaledVector(q.v, dt);
        q.p.toArray(at, i * 3); q.v.toArray(vel, i * 3); q.c.toArray(tint, i * 4); tint[i * 4 + 3] = Math.min(1, q.life / q.max * 1.6);
      });
      geo.instanceCount = P.length; mesh.visible = P.length > 0;
      for (const n of ['at', 'vel', 'tint']) geo.attributes[n].needsUpdate = true;
    },
    clear() { P.length = 0; },
  };
})();

// Ondes de choc : quelques anneaux réutilisés, toujours face à la caméra
const ringTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!, r = g.createRadialGradient(64, 64, 36, 64, 64, 63);
  r.addColorStop(0, 'rgba(255,255,255,0)'); r.addColorStop(0.75, 'rgba(255,255,255,.8)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
})();
const rings = Array.from({ length: 8 }, () => {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: ringTex, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending })); s.visible = false; scene.add(s);
  return { s, t: 1, size: 0, time: 1, a: 1 };
});
let nextRing = 0;
export function shockwave(p: THREE.Vector3, size: number, color = 0xffd9a0, time = 0.45, a = 0.7) {
  const r = rings[nextRing]; nextRing = (nextRing + 1) % rings.length;
  r.s.position.copy(p); r.s.material.color.setHex(color); r.t = 0; r.size = size; r.time = time; r.a = a; r.s.visible = true;
}
/** Fait avancer toutes les particules */
export function updateParticles(dt: number) {
  fire.update(dt); smoke.update(dt); streaks.update(dt); updateShouts(dt);
  for (const r of rings) if (r.s.visible) {
    r.t += dt / r.time; r.s.visible = r.t < 1; const k = 1 - (1 - r.t) ** 3;
    r.s.scale.setScalar(Math.max(0.01, r.size * k)); r.s.material.opacity = r.a * (1 - r.t);
  }
}
export function clearParticles() { fire.clear(); smoke.clear(); streaks.clear(); clearShouts(); for (const r of rings) r.s.visible = false; }

export function sparks(p: THREE.Vector3, n = 10, speed = 40) {
  fire.spawn(p, V(), 0xffe2b0, 1.8, 0.08);
  for (let i = 0; i < n; i++) streaks.spawn(p, rv(speed * 1.3), i % 3 ? 0xffb14a : 0xfff0d0, 0.2 + Math.random() * 0.35, { drag: 2.5 });
}
/** Impact de plume sur la ville */
export function dust(p: THREE.Vector3) { sparks(p, 3, 14); for (let i = 0; i < 3; i++) smoke.spawn(p, rv(4).setY(2 + Math.random() * 3), 0xb9ad9c, 1.2, 0.7 + Math.random() * 0.5, { drag: 1.5, grow: 2.2, a: 0.4 }); }
/** Fumée d'un oiseau abîmé. `harm` : 0 indemne, 1 détruit */
export function damageSmoke(p: THREE.Vector3, v: THREE.Vector3, harm: number, scale = 1) {
  if (harm < 0.5 || Math.random() > harm * 0.6) return;
  smoke.spawn(p, rv(2).addScaledVector(v, 0.15), harm > 0.75 ? 0x33302e : 0x77726c, 0.8 * scale, 1.1 + Math.random() * 0.7, { drag: 1, grow: 3, a: 0.5 });
  if (harm > 0.75 && Math.random() < 0.5) fire.spawn(p, rv(3).addScaledVector(v, 0.6), 0xff7a1a, 0.7 * scale, 0.22, { grow: 0.6, a: 0.8 });
}
export function explode(p: THREE.Vector3, scale = 1, word = '') {
  fire.spawn(p, V(), 0xfff2c8, 18 * scale, 0.16, { grow: 0.8 }); shockwave(p, 34 * scale);
  for (let i = 0; i < 26; i++) streaks.spawn(p, rv(95 * scale), i % 4 ? 0xffb040 : 0xfff0c8, 0.5 + Math.random() * 0.9);
  for (let i = 0; i < 16; i++) smoke.spawn(p, rv(13 * scale).add(V(0, 3, 0)), i % 3 ? 0x5a5866 : 0x33313d, 4.4 * scale, 1 + Math.random() * 1.3, { drag: 1.6, grow: 1.3, a: 0.9 });
  for (let i = 0; i < 6; i++) {                                // débris qui retombent en laissant de la fumée
    const v = rv(46 * scale); for (let k = 0; k < 5; k++) smoke.spawn(V().copy(p).addScaledVector(v, k * 0.05), V().copy(v).multiplyScalar(0.5), 0x4a4854, (1.5 - k * 0.18) * scale, 0.5 + k * 0.12, { drag: 2, g: 6, grow: 0.8, a: 0.9 });
  }
  for (let i = 0; i < 20; i++) smoke.spawn(p, rv(26 * scale), [0xe33a22, 0xff7a1a, 0xffc83d][i % 3], (4.2 - i % 3) * scale, 0.35 + Math.random() * 0.4, { drag: 2.8, grow: 0.7, a: 1 });
  if (word) shout(p, word, 12 * scale);
  boom(p.distanceTo(S.pos));
}
