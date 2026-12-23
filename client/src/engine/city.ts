import * as THREE from 'three';
import { TilesRenderer } from '3d-tiles-renderer/three';
import { TilesFadePlugin } from '3d-tiles-renderer/three/plugins';
import { TILESET } from '../config';
import { phone } from './device';
import { ECEF_TO_LOCAL } from './geo';
import { cityLook } from './mood';
import { backdrop, camera, maxAniso } from './scene';
import { birdShadow } from './shadow';
import { $ } from '../ui/dom';

export const tiles = new TilesRenderer(TILESET);
tiles.registerPlugin(new TilesFadePlugin());
// Téléphone : photos réduites de moitié. Quatre fois plus légères, elles laissent assez de mémoire pour charger les
// bâtiments proches, qui restaient sinon à l'état d'ébauche.
if (phone) tiles.registerPlugin({ async processTileModel(root: THREE.Object3D) {
  const maps = new Set<THREE.Texture>();
  root.traverse(o => { const m = (o as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>).material; if (m?.map) maps.add(m.map); });
  for (const map of maps) {
    const full = map.image; if (!(full instanceof ImageBitmap) || full.width <= 512) continue;
    try { map.image = await createImageBitmap(full, { resizeWidth: full.width >> 1, resizeHeight: full.height >> 1, resizeQuality: 'medium' }); full.close(); map.needsUpdate = true; } catch {}
  }
} });
ECEF_TO_LOCAL.decompose(tiles.group.position, tiles.group.quaternion, tiles.group.scale);
backdrop.add(tiles.group);
tiles.setCamera(camera);
export const probe = new THREE.PerspectiveCamera(80, 1, 1, 900);
probe.rotation.x = -Math.PI / 2;
tiles.setCamera(probe);
tiles.setResolution(probe, 160, 160);

// Matière de la ville, sans passe de rendu en plus : textures plus nettes (biais de mipmap), ombres éclaircies, couleurs de l'ambiance,
// fenêtres allumées à l'heure bleue et ombre de l'oiseau
const HEAD = `uniform vec3 uTint, uLift; uniform float uSat, uLights;
  uniform sampler2D uShadow; uniform float uShadowOn; varying vec3 vCity, vShade;
  float cityHash(vec3 p){ p = fract(p * vec3(.1031,.1030,.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }`;
const GRADE = `#ifdef USE_MAP
  { vec4 t0 = texture2D( map, vMapUv, -0.55 );
    vec3 s = sRGBTransferOETF(t0).rgb;
    vec3 raw = s; float l = dot(s, vec3(.299,.587,.114)); s = mix(vec3(l), s, uSat);
    s *= 1. + .5 * (1. - smoothstep(.06, .5, l));       // débouche les ombres de la photo
    s = clamp((s-.46)*1.09+.47, 0., 1.) * uTint + uLift;
    if (uShadowOn > 0. && vShade.z > 0.) {              // plus haut : ombre plus large, plus floue et plus légère
      vec2 q = (vShade.xy - .5) / (1. + vShade.z / 170.) + .5;
      if (abs(q.x-.5) < .5 && abs(q.y-.5) < .5) {
        float a = textureLod(uShadow, q, clamp(vShade.z / 55., 0., 2.6)).a;
        s *= 1. - a * uShadowOn * mix(.62, .3, min(vShade.z / 350., 1.));
      }
    }
    vec3 lamp = vec3(0.);
    if (uLights > 0.) {                                 // sur les façades, les vitres sombres s'éclairent
      vec3 n = normalize(cross(dFdx(vCity), dFdy(vCity)));
      float wall = 1. - smoothstep(.25, .5, abs(n.y)), far = length(vCity - cameraPosition);
      vec2 grid = vec2(dot(vCity.xz, normalize(vec2(-n.z, n.x) + 1e-4)) / 2.2, vCity.y / 3.1), pane = abs(fract(grid) - .5);
      vec3 cell = vec3(floor(grid), floor(dot(vCity.xz, vec2(.031, .047))));
      float on = step(.62, cityHash(cell)) * smoothstep(.46, .3, l) * smoothstep(.02, -.01, raw.g - max(raw.r, raw.b))
        * smoothstep(.26, .2, pane.x) * smoothstep(.33, .27, pane.y) * step(2., vCity.y) * smoothstep(26., 20., vCity.y);
      lamp = mix(vec3(1.,.5,.16), vec3(1.,.74,.42), cityHash(cell + 7.)) * on * .8;
      // réverbères au pied des murs, projecteurs sur les monuments
      lamp += raw * raw * vec3(1.,.6,.28) * (.55 * exp(-max(vCity.y, 0.) / 7.) + .5 * smoothstep(24., 45., vCity.y));
      lamp *= wall * uLights * smoothstep(1700., 300., far);
    }
    diffuseColor *= sRGBTransferEOTF(vec4(s, t0.a)); diffuseColor.rgb += lamp; }
  #endif`;
function enhance(root: THREE.Object3D) {
  root.traverse(o => {
    const m = (o as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>).material; if (!m || !m.map || m.userData.graded) return;
    m.userData.graded = true; m.map.anisotropy = maxAniso; m.map.needsUpdate = true;
    const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey;
    m.onBeforeCompile = function (sh, r) {
      prev.call(this, sh, r);
      Object.assign(sh.uniforms, cityLook, birdShadow);
      sh.vertexShader = 'uniform mat4 uShadowMatrix; varying vec3 vCity, vShade;\n' + sh.vertexShader.replace('#include <project_vertex>',
        '#include <project_vertex>\n vCity = (modelMatrix * vec4(transformed, 1.)).xyz; vShade = (uShadowMatrix * vec4(vCity, 1.)).xyz;');
      sh.fragmentShader = HEAD + '\n' + sh.fragmentShader.replace('#include <map_fragment>', GRADE);
    };
    m.customProgramCacheKey = function () { return prevKey.call(this) + '|ville'; };
    m.needsUpdate = true;
  });
}
export let modelsLoaded = 0;
tiles.addEventListener('load-model', e => { modelsLoaded++; enhance(e.scene); });
tiles.addEventListener('load-error', e => {
  console.warn('Chargement impossible', e.url, e.error);
  if (!modelsLoaded) $('load').textContent = !navigator.onLine ? 'Pas de connexion. La ville se chargera dès son retour.' : "Impossible de charger le photomaillage de l'Eurométropole. Vérifie ta connexion puis recharge la page.";
});
