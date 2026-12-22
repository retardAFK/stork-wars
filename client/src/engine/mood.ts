// Ambiances : lumière, ciel, brume et teinte de la ville. Les photos de la ville datent de journées de juin,
// leurs ombres sont donc figées : on change la couleur de la lumière, sans aller jusqu'à la nuit noire.
import * as THREE from 'three';
import { floorMesh, fog, scene, sky } from './scene';
import { $ } from '../ui/dom';

interface Mood {
  nom: string;
  /** Position du soleil : x est, y haut, z sud */
  sun: [number, number, number]; zenith: number; haze: number; glow: [number, number, number]; clouds: [number, number];
  /** Lumière reçue par les fumées */
  smoke: number;
  /** Ville : multiplicateur des couleurs, teinte des ombres, saturation, fenêtres allumées */
  tint: [number, number, number]; lift: [number, number, number]; sat: number; lights: number;
  /** Oiseaux : teinte des parties au soleil et à l'ombre */
  comic: [number, number];
}
export const MOODS = {
  midi: { nom: 'Midi', sun: [-0.45, 0.55, 0.7], zenith: 0x457dc7, haze: 0xccdbeb, glow: [1, 0.85, 0.6], clouds: [0xccd4e0, 0xfffaf2], smoke: 0xf4f6fa,
    tint: [1.025, 1, 0.965], lift: [0, 0, 0], sat: 1.16, lights: 0, comic: [0xffffff, 0xbcbfdc] },
  soir: { nom: 'Fin de journée', sun: [-0.86, 0.2, 0.4], zenith: 0x5f82b4, haze: 0xf6cd9c, glow: [1.4, 0.72, 0.3], clouds: [0xb98f94, 0xffdcae], smoke: 0xffd2a4,
    tint: [1.13, 0.95, 0.75], lift: [0.02, 0.005, 0.035], sat: 1.12, lights: 0, comic: [0xffeed2, 0xc79ab0] },
  bleue: { nom: 'Heure bleue', sun: [-0.92, 0.05, 0.3], zenith: 0x14245c, haze: 0x6f7fb4, glow: [1.1, 0.5, 0.34], clouds: [0x303a68, 0x8a86b0], smoke: 0x8c98d0,
    tint: [0.42, 0.48, 0.72], lift: [0.01, 0.018, 0.05], sat: 0.85, lights: 1, comic: [0xc4d0ff, 0x6a72b8] },
} satisfies Record<string, Mood>;
type MoodId = keyof typeof MOODS;
export let moodId: MoodId = 'midi';

/** Lus par la matière de la ville */
export const cityLook = { uTint: { value: new THREE.Vector3() }, uLift: { value: new THREE.Vector3() }, uSat: { value: 1 }, uLights: { value: 0 }, uComic: { value: 1 } };
/** Couleur de la lumière sur les fumées */
export const smokeLight = { value: new THREE.Color() };
const listeners: (() => void)[] = [];
export function onMood(f: () => void) { listeners.push(f); f(); }

const STORE = 'stork-wars-ambiance';
export function setMood(id: MoodId) {
  moodId = id;
  const m: Mood = MOODS[id], u = sky.material.uniforms, sun = u.sun.value as THREE.Vector3;
  sun.set(...m.sun).normalize();
  u.zenith.value.setHex(m.zenith, THREE.LinearSRGBColorSpace); u.haze.value.setHex(m.haze, THREE.LinearSRGBColorSpace);   // le ciel se mélange en sRGB
  u.cloudLow.value.setHex(m.clouds[0], THREE.LinearSRGBColorSpace); u.cloudHigh.value.setHex(m.clouds[1], THREE.LinearSRGBColorSpace);
  u.glow.value.set(...m.glow);
  fog.color.setHex(m.haze); (scene.background as THREE.Color).setHex(m.haze);
  cityLook.uTint.value.set(...m.tint); cityLook.uLift.value.set(...m.lift); cityLook.uSat.value = m.sat; cityLook.uLights.value = m.lights;
  floorMesh.material.color.setHex(0x8d9a7d).multiply(new THREE.Color().setRGB(...m.tint, THREE.SRGBColorSpace));
  smokeLight.value.setHex(m.smoke);
  for (const f of listeners) f();
}
const select = $<HTMLSelectElement>('mood');
for (const [id, m] of Object.entries(MOODS)) select.append(new Option(m.nom, id));
let saved: string | null = null;
try { saved = localStorage.getItem(STORE); } catch {}
select.value = saved && saved in MOODS ? saved : 'midi';
select.onchange = () => { setMood(select.value as MoodId); try { localStorage.setItem(STORE, select.value); } catch {} };
setMood(select.value as MoodId);
