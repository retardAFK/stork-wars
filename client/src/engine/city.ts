import * as THREE from 'three';
import { TilesRenderer } from '3d-tiles-renderer/three';
import { TilesFadePlugin } from '3d-tiles-renderer/three/plugins';
import { TILESET } from '../config';
import { ECEF_TO_LOCAL } from './geo';
import { camera, maxAniso, scene } from './scene';
import { $ } from '../ui/dom';

export const tiles = new TilesRenderer(TILESET);
tiles.registerPlugin(new TilesFadePlugin());
ECEF_TO_LOCAL.decompose(tiles.group.position, tiles.group.quaternion, tiles.group.scale);
scene.add(tiles.group);
tiles.setCamera(camera);
export const probe = new THREE.PerspectiveCamera(80, 1, 1, 900);
probe.rotation.x = -Math.PI / 2;
tiles.setCamera(probe);
tiles.setResolution(probe, 160, 160);

// Textures plus nettes (biais de mipmap) et couleurs plus franches, sans passe de rendu en plus
const GRADE = `#ifdef USE_MAP
  { vec4 t0 = texture2D( map, vMapUv, -0.55 );
    vec3 s = sRGBTransferOETF(t0).rgb;
    float l = dot(s, vec3(.299,.587,.114)); s = mix(vec3(l), s, 1.16);
    s = clamp((s-.46)*1.09+.47, 0., 1.) * vec3(1.025,1.0,.965);
    diffuseColor *= sRGBTransferEOTF(vec4(s, t0.a)); }
  #endif`;
function enhance(root: THREE.Object3D) {
  root.traverse(o => {
    const m = (o as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>).material; if (!m || !m.map || m.userData.graded) return;
    m.userData.graded = true; m.map.anisotropy = maxAniso; m.map.needsUpdate = true;
    const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey;
    m.onBeforeCompile = function (sh, r) { prev.call(this, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', GRADE); };
    m.customProgramCacheKey = function () { return prevKey.call(this) + '|grade'; };
    m.needsUpdate = true;
  });
}
export let modelsLoaded = 0;
tiles.addEventListener('load-model', e => { modelsLoaded++; enhance(e.scene); });
tiles.addEventListener('load-error', e => {
  console.warn('Chargement impossible', e.url, e.error);
  if (!modelsLoaded) $('load').textContent = "Impossible de charger le photomaillage de l'Eurométropole. Vérifie ta connexion puis recharge la page.";
});
