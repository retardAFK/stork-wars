// Mode Balade : découverte des communes et des lieux, se poser, se téléporter
import { COMMUNES, METROPOLE, PLACES, communeAt } from '@stork-wars/shared';
import * as THREE from 'three';
import { burst, tone } from '../effects/audio';
import { toGeo, toLocal } from '../engine/geo';
import { hcache, surfaceAt } from '../engine/heights';
import { angleDiff, clamp, damp, fwd } from '../engine/math';
import { camera, scene } from '../engine/scene';
import { frame } from '../engine/time';
import { begin } from './battle';
import { cam } from './camera';
import { type Input } from './input';
import { S } from './state';
import { $ } from '../ui/dom';
import { toast } from '../ui/toast';

export interface Spot { id: string; nom: string; kind: 'commune' | 'lieu'; lat: number; lon: number; pos: THREE.Vector3; found: boolean }
const STORE = 'stork-wars-balade';
const known = new Set<string>((() => { try { const v = JSON.parse(localStorage.getItem(STORE) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } })());
const spot = (kind: Spot['kind']) => ([id, nom, lat, lon]: [string, string, number, number]): Spot => ({ id, nom, kind, lat, lon, pos: toLocal(lat, lon, 0), found: known.has(id) });
export const communes = COMMUNES.map(c => spot('commune')([c.code, c.nom, c.lat, c.lon])), places = PLACES.map(spot('lieu'));
const count = (l: Spot[]) => l.filter(s => s.found).length;
export const progress = () => `Communes ${count(communes)}/${communes.length} · Lieux ${count(places)}/${places.length}`;

/** Dernier endroit survolé, affiché en haut de l'écran */
export let here = '';
const flat = (p: THREE.Vector3) => Math.hypot(p.x - S.pos.x, p.z - S.pos.z);
export function updateStroll() {
  if (frame % 15) return;
  const geo = toGeo(S.pos), code = communeAt(geo.lat, geo.lon)?.code;
  const lieu = places.find(p => flat(p.pos) < 170), commune = communes.find(c => c.id === code);
  here = (lieu ?? commune)?.nom ?? "Hors de l'Eurométropole";
  const near = [lieu, commune].find(s => s && !s.found); if (!near) return;
  near.found = true; known.add(near.id);
  try { localStorage.setItem(STORE, JSON.stringify([...known])); } catch {}
  const list = near.kind === 'lieu' ? places : communes, all = count(list) === list.length;
  toast(all ? (near.kind === 'lieu' ? 'Tous les lieux sont découverts !' : "Toute l'Eurométropole est découverte !") : `${near.kind === 'lieu' ? 'Lieu découvert' : 'Commune découverte'} : ${near.nom}`, 2600);
  (all ? [523, 659, 784, 1047] : [784, 1047]).forEach((f, i) => tone(f, 0.5, 0.09, 'sine', i * 0.12));
}
export function toggleMigration() {
  if (S.perch) return;
  S.migration = !S.migration; toast(S.migration ? 'Migration : vol rapide' : 'Vitesse de balade', 1200);
}
/** Claquement de bec, le cri de la cigogne */
export function clatter() { for (let i = 0; i < 16; i++) burst(1900, 0.035, 0.7, 'bandpass', undefined, i * 0.065 + Math.random() * 0.01); }

// Balises : une colonne de lumière sur chaque lieu, verte une fois découvert
const beacons = new THREE.Group(); beacons.visible = false; scene.add(beacons);
const column = new THREE.CylinderGeometry(1, 1, 1, 12, 1, true); column.translate(0, 0.5, 0);
for (const p of places) {
  const m = new THREE.Mesh(column, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide }));
  m.position.set(p.pos.x, -40, p.pos.z); beacons.add(m);
}
export function drawBeacons() {
  beacons.visible = S.game === 'balade' && S.mode !== 'menu'; if (!beacons.visible) return;
  places.forEach((p, i) => {
    const m = beacons.children[i] as THREE.Mesh<THREE.CylinderGeometry, THREE.MeshBasicMaterial>, d = Math.hypot(p.pos.x - camera.position.x, p.pos.z - camera.position.z);
    const r = clamp(d * 0.0022, 1, 14); m.scale.set(r, 300, r);
    m.material.color.set(p.found ? 0x5fd08a : 0xffb13d); m.material.opacity = clamp((d - 80) / 700, 0, 1) * 0.45;
  });
}
export function startStroll() {
  here = 'Eurométropole de Strasbourg'; begin('balade');
  toast('Bon vol ! Survole les communes et les lieux pour les découvrir', 3000);
}

const A = toLocal(METROPOLE.n, METROPOLE.w), B = toLocal(METROPOLE.s, METROPOLE.e);
/** Mètres parcourus au-delà du photomaillage, et cap pour y revenir */
export function strollEdge() {
  const off = Math.max(A.x - S.pos.x, S.pos.x - B.x, A.z - S.pos.z, S.pos.z - B.z, 0);
  return { off, x: (A.x + B.x) / 2, z: (A.z + B.z) / 2 };
}

/** Descend se poser sur ce qui se trouve dessous, ou redécolle */
export function togglePerch() {
  if (S.perch) return takeOff();
  if (S.move) return;
  if (S.pos.y - S.ground > 90) return toast('Descends un peu pour te poser', 1300);
  S.perch = { down: false }; S.migration = false; tone(420, 0.35, 0.08, 'sine', 0, 260);
}
function takeOff() {
  S.perch = null; S.speed = S.spec.cruise * 0.6; S.pitch = 0.6; tone(300, 0.4, 0.08, 'sine', 0, 620);
}
/** Hauteur du corps au-dessus des pattes posées */
const FEET = { cigogne: 2.5, faucon: 1.15, chouette: 0.95, coq: 1.6 };
/** Vol pendant l'atterrissage et au repos ; faux si l'oiseau vole */
export function flyPerch(dt: number, inp: Input) {
  const p = S.perch; if (!p) return false;
  if (inp.boost || inp.climb > 0.5) { takeOff(); return false; }
  S.speed = damp(S.speed, 0, 2.6, dt); S.pitch = damp(S.pitch, p.down ? 0.12 : 0.25, 4, dt); S.roll = damp(S.roll, 0, 6, dt);
  S.yaw += inp.turn * (p.down ? 1 : 0.5) * dt;
  S.pos.x += Math.sin(S.yaw) * S.speed * dt; S.pos.z -= Math.cos(S.yaw) * S.speed * dt; S.vel.set(0, 0, 0);
  const h = surfaceAt(S.pos.x, S.pos.z); if (h !== null) S.ground = h;
  const feet = S.ground + FEET[S.kind], gap = S.pos.y - feet;
  S.pos.y -= gap < 0 ? gap * Math.min(1, 12 * dt) : Math.min(gap, Math.max(1.2, Math.min(18, gap * 1.6)) * dt);
  if (!p.down && Math.abs(gap) < 0.15 && S.speed < 1) { p.down = true; S.speed = 0; }
  return true;
}

let fadeTimer: ReturnType<typeof setTimeout> | undefined;
/** Arrive à 260 m du point demandé, face à lui */
export function teleport(lat: number, lon: number, nom: string) {
  if (S.game !== 'balade') return;
  const goal = toLocal(lat, lon, 0);
  S.pos.copy(goal).addScaledVector(fwd(S.yaw, 0), -260); S.pos.y = 170;
  S.perch = S.move = null; S.pitch = S.roll = 0; S.speed = S.spec.cruise; S.ground = 0; hcache.clear();
  cam.yaw += angleDiff(S.yaw, cam.yaw); cam.pitch = 0;
  $('fade').textContent = nom; $('fade').classList.add('show');
  clearTimeout(fadeTimer); fadeTimer = setTimeout(() => $('fade').classList.remove('show'), 900);
  tone(300, 0.6, 0.09, 'sine', 0, 1200);
}
