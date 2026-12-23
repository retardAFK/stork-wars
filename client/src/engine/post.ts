// Affichage final : le décor, ses traits d'encre, puis les oiseaux et les effets, avec un halo autour de ce qui brille.
// Encre et halo demandent chacun une passe de plus : ils sont absents sur téléphone et en qualité fluide,
// et la qualité automatique peut les couper.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { backdrop, camera, renderer, scene } from './scene';

let composer: EffectComposer | null = null, wanted = false;
/** Couleurs lumineuses : au-delà de 1, donc prises dans le halo quand il est actif */
export const HOT = 2.2;
export function setHalo(on: boolean) {
  wanted = on;
  if (!on && composer) { composer.passes.forEach(p => p.dispose()); composer.dispose(); composer = null; }
}
export const halo = () => wanted;

// Traits d'encre de la ville, tirés de la distance de chaque pixel et non des couleurs de la photo : ils suivent
// les toits, les murs et les arbres sans moucheter les tuiles. Même passe : ombre douce au pied des volumes.
let city: THREE.WebGLRenderTarget | null = null, inked = false;
const ink = new THREE.ShaderMaterial({
  depthFunc: THREE.AlwaysDepth, toneMapped: false,
  uniforms: { view: { value: null }, depth: { value: null }, px: { value: new THREE.Vector2() }, pen: { value: 1 }, near: { value: 1 }, far: { value: 1 } },
  vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }',
  fragmentShader: `varying vec2 v; uniform sampler2D view; uniform highp sampler2D depth; uniform vec2 px; uniform float pen, near, far;
    // inverse de la distance : varie en ligne droite à l'écran sur une surface plane
    float inv(vec2 o){ float d = texture2D(depth, v + o * px).x; return (far - d * (far - near)) / (far * near); }
    float bend(vec2 o, float a){ return (inv(o) + inv(-o) - 2. * a) / a; }
    void main(){
      float d = texture2D(depth, v).x, a = inv(vec2(0.)), z = 1. / a, line = 0., shade = 0.;
      vec3 c = texture2D(view, v).rgb;
      if (d < 1. && z < 1000.) {
        float r = 1.2 * pen, soft = min(1., 60. / z + .25);
        vec4 b = vec4(bend(vec2(r, 0.), a), bend(vec2(0., r), a), bend(vec2(r, r) * .75, a), bend(vec2(r, -r) * .75, a));
        vec4 e = max(smoothstep(vec4(.02), vec4(.045), abs(b) * soft), smoothstep(vec4(.05), vec4(.1), -b));
        line = max(max(e.x, e.y), max(e.z, e.w)) * .85 * smoothstep(1000., 200., z);
        float reach = min(1300. / z, 50.) * pen;
        for (int i = 0; i < 10; i++) {
          float t = float(i) * 2.4, gap = z - 1. / inv(vec2(cos(t), sin(t)) * reach * float(i + 1) / 10.);
          shade += smoothstep(.4, 2.5, gap) * (1. - smoothstep(6., 16., gap));
        }
        shade *= .06 * smoothstep(1000., 400., z);
      }
      gl_FragColor = vec4(mix(c * (1. - shade), vec3(.007, .006, .012), line), 1.); gl_FragDepth = d;
      #include <colorspace_fragment>
    }` });
const sheet = new FullScreenQuad(ink);
/** `density` : pixels de rendu par pixel d'écran, pour garder la même épaisseur de trait */
export function setInk(on: boolean, density: number) {
  inked = on; ink.uniforms.pen.value = Math.max(1, density);
  if (!on && city) { city.depthTexture!.dispose(); city.dispose(); city = null; }
}

const size = new THREE.Vector2();
/** Dessine l'image complète dans `target`, ou à l'écran */
function draw(target: THREE.WebGLRenderTarget | null) {
  if (inked) {
    renderer.getDrawingBufferSize(size);
    if (!city) city = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(size.x, size.y, THREE.FloatType) });
    else if (city.width !== size.x || city.height !== size.y) city.setSize(size.x, size.y);
    renderer.setRenderTarget(city); renderer.render(backdrop, camera);
    const u = ink.uniforms;
    u.view.value = city.texture; u.depth.value = city.depthTexture; u.px.value.set(1 / size.x, 1 / size.y); u.near.value = camera.near; u.far.value = camera.far;
    renderer.setRenderTarget(target); sheet.render(renderer);
  } else { renderer.setRenderTarget(target); renderer.render(backdrop, camera); }
  renderer.autoClear = false; renderer.render(scene, camera); renderer.autoClear = true;
}
class GamePass extends Pass {
  constructor() { super(); this.needsSwap = false; }
  render(_: THREE.WebGLRenderer, __: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget) { renderer.autoClear = true; draw(this.renderToScreen ? null : read); renderer.autoClear = false; }
}
export function present() {
  if (!wanted) return draw(null);
  renderer.getDrawingBufferSize(size);
  if (!composer) {
    composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 }));
    composer.setPixelRatio(1);
    composer.addPass(new GamePass());
    composer.addPass(new UnrealBloomPass(size.clone(), 0.42, 0.55, 1.02));
    composer.addPass(new OutputPass());
  }
  const t = composer.renderTarget1;
  if (t.width !== size.x || t.height !== size.y) composer.setSize(size.x, size.y);
  composer.render();
}
