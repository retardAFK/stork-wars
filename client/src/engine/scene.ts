import * as THREE from 'three';
import { phone } from './device';
import { $ } from '../ui/dom';

export const canvas = $<HTMLCanvasElement>('c');
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: !phone, powerPreference: 'high-performance' });
export const maxAniso = renderer.capabilities.getMaxAnisotropy();
/** Oiseaux, tirs et effets, dessinés par-dessus le décor */
export const scene = new THREE.Scene();
/** Décor : ville, ciel et sol, dessinés d'abord (post.ts y ajoute les traits d'encre) */
export const backdrop = new THREE.Scene();
const HAZE = new THREE.Color(0xccdbeb);
backdrop.background = HAZE.clone();
export const fog = new THREE.Fog(HAZE, 900, 12000);
scene.fog = backdrop.fog = fog;
export const camera = new THREE.PerspectiveCamera(62, 1, 1, 30000);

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
sky.frustumCulled = false; sky.renderOrder = -10; backdrop.add(sky);

export const floorMesh = new THREE.Mesh(new THREE.CircleGeometry(40000, 48), new THREE.MeshBasicMaterial({ color: 0x8d9a7d }));
floorMesh.rotation.x = -Math.PI / 2; floorMesh.position.y = -45; backdrop.add(floorMesh);
