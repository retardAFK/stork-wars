import * as THREE from 'three';
import { phone } from './device';
import { $ } from '../ui/dom';

export const canvas = $<HTMLCanvasElement>('c');
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: !phone, powerPreference: 'high-performance' });
export const maxAniso = renderer.capabilities.getMaxAnisotropy();
export const scene = new THREE.Scene();
const HAZE = new THREE.Color(0xccdbeb);
scene.background = HAZE.clone();
export const fog = new THREE.Fog(HAZE, 900, 12000);
scene.fog = fog;
export const camera = new THREE.PerspectiveCamera(62, 1, 1, 30000);
export const hemiLight = new THREE.HemisphereLight(), sunLight = new THREE.DirectionalLight(); scene.add(hemiLight, sunLight);   // réglées par mood.ts

const SKY_GLSL = `uniform vec3 sun, zenith, haze, glow, cloudLow, cloudHigh; uniform float time; varying vec3 d;
  float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
  float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
  float fbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<5;i++){ s+=a*n(p); p=p*2.03+17.1; a*=.5; } return s; }
  void main(){ vec3 v = normalize(d); float y = max(v.y, 0.);
    vec3 c = mix(haze, zenith, pow(y, .55));
    float s = max(dot(v, sun), 0.); c += glow * pow(s,8.) * mix(.18, .5, 1.-sun.y);
    vec2 uv = v.xz / (y + .09) * .9 + time*.003; float k = fbm(uv + vec2(3.1,1.7));
    float cl = smoothstep(.48,.78,k) * smoothstep(.015,.14,y);
    c = mix(c, mix(cloudLow, cloudHigh, smoothstep(.55,.85,k)) + glow * pow(s,6.) * .2, cl*.9);
    gl_FragColor = sRGBTransferEOTF(vec4(min(c, 1.), 1.));
    gl_FragColor.rgb += glow * (pow(s,900.)*3. + pow(s,60.)*.12) * (1.-cl*.8);
    #include <colorspace_fragment>
  }`;
export const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
  uniforms: { sun: { value: new THREE.Vector3() }, time: { value: 0 }, glow: { value: new THREE.Vector3() },
    zenith: { value: new THREE.Color() }, haze: { value: new THREE.Color() }, cloudLow: { value: new THREE.Color() }, cloudHigh: { value: new THREE.Color() } },
  vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix)*position*100.0, 1.0); gl_Position = p.xyww; }',
  fragmentShader: SKY_GLSL,
}));
sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);

export interface EnvLook { zenith: number; haze: number; ground: number; glow: [number, number, number] }
/** Reflets du métal : un petit environnement ciel + sol */
export function makeEnv(look: EnvLook, sun: THREE.Vector3) {
  const s = new THREE.Scene(), pmrem = new THREE.PMREMGenerator(renderer);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide,
    uniforms: { zenith: { value: new THREE.Color(look.zenith) }, haze: { value: new THREE.Color(look.haze) }, ground: { value: new THREE.Color(look.ground) },
      glow: { value: new THREE.Vector3(...look.glow) }, sun: { value: sun } },
    vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform vec3 zenith, haze, ground, glow, sun; varying vec3 d; void main(){ vec3 v=normalize(d);
      vec3 c = v.y>0. ? mix(haze*1.25, zenith*1.2, pow(v.y,.5)) : mix(ground, ground*.25, -v.y);
      c += glow*2.6*pow(max(dot(v,sun),0.),60.);
      gl_FragColor=vec4(c,1.); }` }));
  s.add(ball);
  const texture = pmrem.fromScene(s).texture;
  pmrem.dispose(); ball.geometry.dispose(); ball.material.dispose();
  return texture;
}

export const floorMesh = new THREE.Mesh(new THREE.CircleGeometry(40000, 48), new THREE.MeshBasicMaterial({ color: 0x8d9a7d }));
floorMesh.rotation.x = -Math.PI / 2; floorMesh.position.y = -45; scene.add(floorMesh);
