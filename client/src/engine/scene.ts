import * as THREE from 'three';
import { phone } from './device';
import { $ } from '../ui/dom';

export const canvas = $<HTMLCanvasElement>('c');
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: !phone, powerPreference: 'high-performance' });
export const maxAniso = renderer.capabilities.getMaxAnisotropy();
export const scene = new THREE.Scene();
const HAZE = new THREE.Color(0xccdbeb);
scene.background = HAZE;
export const fog = new THREE.Fog(HAZE, 900, 12000);
scene.fog = fog;
export const camera = new THREE.PerspectiveCamera(62, 1, 1, 30000);
const SUN = new THREE.Vector3(-0.45, 0.55, 0.7).normalize();
scene.add(new THREE.HemisphereLight(0xdfeeff, 0x8a7f6a, 1.6));
export const sunLight = new THREE.DirectionalLight(0xfff0d8, 2.2); sunLight.position.copy(SUN); scene.add(sunLight);

const SKY_GLSL = `uniform vec3 sun; uniform float time; varying vec3 d;
  float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
  float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
  float fbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<5;i++){ s+=a*n(p); p=p*2.03+17.1; a*=.5; } return s; }
  void main(){ vec3 v = normalize(d); float y = max(v.y, 0.);
    vec3 c = mix(vec3(.80,.86,.92), vec3(.27,.49,.78), pow(y, .55));
    float s = max(dot(v, sun), 0.); c += vec3(1.,.85,.6) * (pow(s,8.)*.18 + pow(s,900.)*1.2);
    vec2 uv = v.xz / (y + .09) * .9 + time*.003; float k = fbm(uv + vec2(3.1,1.7));
    float cl = smoothstep(.48,.78,k) * smoothstep(.015,.14,y);
    c = mix(c, mix(vec3(.80,.83,.88), vec3(1.,.98,.95), smoothstep(.55,.85,k)), cl*.9);
    gl_FragColor = sRGBTransferEOTF(vec4(min(c, 1.), 1.));
    #include <colorspace_fragment>
  }`;
export const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
  uniforms: { sun: { value: SUN }, time: { value: 0 } },
  vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix)*position*100.0, 1.0); gl_Position = p.xyww; }',
  fragmentShader: SKY_GLSL,
}));
sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);

// Reflets du métal : un petit environnement ciel + sol
export const envMap = (() => {
  const s = new THREE.Scene();
  s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide,
    vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 d; void main(){ vec3 v=normalize(d);
      vec3 c = v.y>0. ? mix(vec3(1.,.93,.82), vec3(.3,.5,.85), pow(v.y,.5)) : mix(vec3(.55,.42,.34), vec3(.16,.14,.13), -v.y);
      c += vec3(2.5,2.1,1.5)*pow(max(dot(v,normalize(vec3(-.45,.55,.7))),0.),60.);
      gl_FragColor=vec4(c,1.); }` })));
  return new THREE.PMREMGenerator(renderer).fromScene(s).texture;
})();

export const floorMesh = new THREE.Mesh(new THREE.CircleGeometry(40000, 48), new THREE.MeshBasicMaterial({ color: 0x8d9a7d }));
floorMesh.rotation.x = -Math.PI / 2; floorMesh.position.y = -45; scene.add(floorMesh);
