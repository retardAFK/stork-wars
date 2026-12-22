// Matière « bande dessinée » : aplats en trois tons, hachures dans la pénombre, reflet franc et contour à l'encre
import * as THREE from 'three';
import { MOODS, moodId, onMood } from '../engine/mood';
import { HOT } from '../engine/post';
import { renderer } from '../engine/scene';

const INK = new THREE.Color(0x14121c);
// Lumière partagée par tous les oiseaux, réglée par l'ambiance
const light = { sun: { value: new THREE.Vector3() }, lit: { value: new THREE.Color() }, shade: { value: new THREE.Color() }, dots: { value: 9 }, hot: { value: HOT } };
onMood(() => {
  const m = MOODS[moodId], c = m.comic;
  light.sun.value.set(...m.sun).setY(Math.max(m.sun[1], 0.5)).normalize(); light.lit.value.setHex(c[0]); light.shade.value.setHex(c[1]);
});
export interface Toon { body: THREE.ShaderMaterial; line: THREE.ShaderMaterial; setOpacity(a: number): void; setFlash(f: number): void; dispose(): void }
const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); blank.needsUpdate = true;

/** `ace` : version sombre et rouge, pour les as ennemis */
export function makeToon(ace = false): Toon {
  const own = { map: { value: blank as THREE.Texture }, mask: { value: blank as THREE.Texture }, opacity: { value: 1 }, flash: { value: 0 }, ace: { value: ace ? 1 : 0 }, ink: { value: INK } };
  const body = new THREE.ShaderMaterial({ uniforms: { ...light, ...own },
    vertexShader: `varying vec2 vUv; varying vec3 vN, vW; void main(){ vUv = uv; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform sampler2D map, mask; uniform vec3 sun, lit, shade; uniform float opacity, flash, ace, dots, hot; varying vec2 vUv; varying vec3 vN, vW;
      void main(){
        vec3 c = texture2D(map, vUv).rgb; vec4 k = texture2D(mask, vUv); vec3 N = normalize(vN), E = normalize(cameraPosition - vW);
        if (ace > 0.) { float l = dot(c, vec3(.3,.6,.1)), warm = smoothstep(.1, .35, c.r - c.b); c = mix(vec3(.022,.02,.032) + l * vec3(.17,.14,.2), vec3(.62,.03,.02) * (.35 + l * 1.4), warm); }
        float d = dot(N, sun), hatch = step(.6, fract((gl_FragCoord.x + gl_FragCoord.y) / dots));
        vec3 dark = c * shade, day = c * lit;
        vec3 o = d > .2 ? day : d > -.12 ? mix(day, dark, hatch) : dark;
        // reflet net sur la laque et le vitrage
        float s = dot(N, normalize(sun + E)); o = mix(o, lit, step(.02, k.r) * step(1. - k.r * .06, s) * .92);
        float sky = smoothstep(.62, .64, reflect(-E, N).y) * k.r; o += sky * vec3(.05,.09,.14) * lit;
        o = mix(o, c * mix(1.1, hot, k.g), smoothstep(.2, .5, k.g));
        o = mix(o, vec3(1.), flash);
        gl_FragColor = vec4(o, opacity);
        #include <colorspace_fragment>
      }` });
  // Coque retournée : épaisseur constante de près, jamais moins d'un trait de plume de loin
  const line = new THREE.ShaderMaterial({ uniforms: own, side: THREE.BackSide,
    vertexShader: `attribute vec3 soft; void main(){ vec4 p = viewMatrix * modelMatrix * vec4(position, 1.); vec3 N = normalize(mat3(viewMatrix) * mat3(modelMatrix) * soft);
      p.xyz += N * clamp(-p.z * .0019, .014, .16); gl_Position = projectionMatrix * p; }`,
    fragmentShader: `uniform vec3 ink; uniform float opacity, ace; void main(){ gl_FragColor = vec4(mix(ink, vec3(.02,.0,.004), ace), opacity);\n#include <colorspace_fragment>\n}` });
  return { body, line,
    setOpacity(a) { own.opacity.value = a; for (const m of [body, line]) if (m.transparent !== a < 1) { m.transparent = a < 1; m.depthWrite = a >= 1; m.needsUpdate = true; } },
    setFlash(f) { own.flash.value = f; },
    dispose() { body.dispose(); line.dispose(); } };
}
/** Les hachures gardent la même taille à l'œil quelle que soit la résolution de rendu */
export function sizeHatching() { light.dots.value = 9 * renderer.getPixelRatio(); }
