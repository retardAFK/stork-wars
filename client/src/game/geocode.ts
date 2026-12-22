// Recherche d'un endroit par son nom : communes et lieux du jeu d'abord, puis service de géocodage
import { INSEE } from '@stork-wars/shared';
import { GEOCODE } from '../config';
import { communes, places } from './stroll';

export interface Hit { nom: string; detail: string; lat: number; lon: number }
const plain = (s: string) => s.toLowerCase().replace(/œ/g, 'oe').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
export function localHits(q: string): Hit[] {
  const words = plain(q).split(' ').filter(Boolean); if (!words.length) return [];
  return [...places, ...communes].filter(s => { const n = plain(s.nom).split(' '); return words.every(w => n.some(x => x.startsWith(w))); })
    .map(s => ({ nom: s.nom, detail: s.kind === 'lieu' ? 'Lieu' : 'Commune', lat: s.lat, lon: s.lon }));
}
const first = (v: unknown): string => String((Array.isArray(v) ? v[0] : v) ?? '');
async function ask(index: 'address' | 'poi', q: string, signal: AbortSignal): Promise<Hit[]> {
  const params = new URLSearchParams({ q, index, limit: '20', autocomplete: '1', lat: '48.5819', lon: '7.7510' });
  const r = await fetch(`${GEOCODE}?${params}`, { signal }); if (!r.ok) throw new Error(`Géocodage : ${r.status}`);
  const { features = [] } = await r.json() as { features?: { geometry: { coordinates: [number, number] }; properties: Record<string, unknown> }[] };
  // le code INSEE d'un lieu est une liste, celui d'une adresse un texte
  return features.filter(f => [f.properties.citycode].flat().some(c => INSEE.has(String(c)))).map(({ geometry, properties: p }) => {
    const city = first(p.city), nom = index === 'poi' ? first(p.toponym) || first(p.name) : first(p.name) || first(p.label);
    return { nom, detail: p.type === 'municipality' ? 'Commune' : index === 'poi' ? [first(p.category), city].filter(Boolean).join(' · ') : city, lat: geometry.coordinates[1], lon: geometry.coordinates[0] };
  });
}
/** `partial` : au moins un des deux index n'a pas répondu */
export async function search(q: string, signal: AbortSignal): Promise<{ hits: Hit[]; partial: boolean }> {
  const found = await Promise.allSettled([ask('poi', q, signal), ask('address', q, signal)]);
  signal.throwIfAborted();
  const [poi, address] = found.map(f => f.status === 'fulfilled' ? f.value : []);
  const hits: Hit[] = localHits(q), own = new Set(hits.map(h => plain(h.nom))), seen = new Set<string>();
  // alterne lieux et adresses pour que les deux restent visibles
  for (let i = 0; i < Math.max(poi.length, address.length); i++) for (const h of [poi[i], address[i]]) {
    if (!h) continue;
    const id = plain(h.nom + ' ' + h.detail);
    if (own.has(plain(h.nom)) || seen.has(id)) continue; seen.add(id); hits.push(h);
  }
  return { hits: hits.slice(0, 8), partial: found.some(f => f.status === 'rejected') };
}
