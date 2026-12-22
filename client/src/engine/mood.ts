// Ambiances : lumière, ciel, brume et teinte de la ville. Les photos de la ville datent de journées de juin,
// leurs ombres sont donc figées : on change la couleur de la lumière, sans aller jusqu'à la nuit noire.
import * as THREE from 'three';
import { floorMesh, fog, hemiLight, makeEnv, scene, sky, sunLight, type EnvLook } from './scene';
import { $ } from '../ui/dom';

interface Mood extends EnvLook {
  nom: string;
  /** Position du soleil : x est, y haut, z sud */
  sun: [number, number, number]; sunLight: [number, number]; hemi: [number, number, number];
  haze: number; clouds: [number, number];
  /** Ville : multiplicateur des couleurs, teinte des ombres, saturation, fenêtres allumées */
  tint: [number, number, number]; lift: [number, number, number]; sat: number; lights: number;
}
export const MOODS = {
  midi: { nom: 'Midi', sun: [-0.45, 0.55, 0.7], sunLight: [0xfff0d8, 2.2], hemi: [0xdfeeff, 0x8a7f6a, 1.6],
    zenith: 0x457dc7, haze: 0xccdbeb, glow: [1, 0.85, 0.6], clouds: [0xccd4e0, 0xfffaf2], ground: 0x8c6b57,
    tint: [1.025, 1, 0.965], lift: [0, 0, 0], sat: 1.16, lights: 0 },
  soir: { nom: 'Fin de journée', sun: [-0.86, 0.2, 0.4], sunLight: [0xffb469, 3], hemi: [0xffd9b8, 0x6b5a5c, 1.25],
    zenith: 0x5f82b4, haze: 0xf6cd9c, glow: [1.4, 0.72, 0.3], clouds: [0xb98f94, 0xffdcae], ground: 0x7a5040,
    tint: [1.13, 0.95, 0.75], lift: [0.02, 0.005, 0.035], sat: 1.12, lights: 0 },
  bleue: { nom: 'Heure bleue', sun: [-0.92, 0.05, 0.3], sunLight: [0x9db4ff, 1.1], hemi: [0x7f9be8, 0x3d3a52, 1.5],
    zenith: 0x14245c, haze: 0x6f7fb4, glow: [1.1, 0.5, 0.34], clouds: [0x303a68, 0x8a86b0], ground: 0x2c2a40,
    tint: [0.42, 0.48, 0.72], lift: [0.01, 0.018, 0.05], sat: 0.85, lights: 1 },
} satisfies Record<string, Mood>;
type MoodId = keyof typeof MOODS;

/** Lus par la matière de la ville */
export const cityLook = { uTint: { value: new THREE.Vector3() }, uLift: { value: new THREE.Vector3() }, uSat: { value: 1 }, uLights: { value: 0 } };
/** Reflets du ciel, refaits à chaque ambiance */
export let envMap: THREE.Texture;
/** Couleur de la lumière sur les fumées */
export const smokeLight = { value: new THREE.Color() };
const listeners: (() => void)[] = [];
export function onMood(f: () => void) { listeners.push(f); f(); }

const STORE = 'stork-wars-ambiance';
export function setMood(id: MoodId) {
  const m: Mood = MOODS[id], u = sky.material.uniforms, sun = u.sun.value as THREE.Vector3;
  sun.set(...m.sun).normalize();
  u.zenith.value.setHex(m.zenith, THREE.LinearSRGBColorSpace); u.haze.value.setHex(m.haze, THREE.LinearSRGBColorSpace);   // le ciel se mélange en sRGB
  u.cloudLow.value.setHex(m.clouds[0], THREE.LinearSRGBColorSpace); u.cloudHigh.value.setHex(m.clouds[1], THREE.LinearSRGBColorSpace);
  u.glow.value.set(...m.glow);
  fog.color.setHex(m.haze); (scene.background as THREE.Color).setHex(m.haze);
  sunLight.position.copy(sun).setY(Math.max(sun.y, 0.25)); sunLight.color.setHex(m.sunLight[0]); sunLight.intensity = m.sunLight[1];
  hemiLight.color.setHex(m.hemi[0]); hemiLight.groundColor.setHex(m.hemi[1]); hemiLight.intensity = m.hemi[2];
  cityLook.uTint.value.set(...m.tint); cityLook.uLift.value.set(...m.lift); cityLook.uSat.value = m.sat; cityLook.uLights.value = m.lights;
  floorMesh.material.color.setHex(0x8d9a7d).multiply(new THREE.Color().setRGB(...m.tint, THREE.SRGBColorSpace));
  smokeLight.value.copy(hemiLight.color).lerp(sunLight.color, 0.5).multiplyScalar(id === 'bleue' ? 0.5 : 1);
  envMap?.dispose(); envMap = makeEnv(m, sun);
  for (const f of listeners) f();
}
const select = $<HTMLSelectElement>('mood');
for (const [id, m] of Object.entries(MOODS)) select.append(new Option(m.nom, id));
let saved: string | null = null;
try { saved = localStorage.getItem(STORE); } catch {}
select.value = saved && saved in MOODS ? saved : 'midi';
select.onchange = () => { setMood(select.value as MoodId); try { localStorage.setItem(STORE, select.value); } catch {} };
setMood(select.value as MoodId);
