// Génère shared/src/communes.ts : mairie et contour simplifié des communes de l'Eurométropole.
// Source : API Géo (geo.api.gouv.fr), Licence Ouverte 2.0. À lancer avec : node tools/communes.mjs
import { writeFile } from 'node:fs/promises';

const EPCI = '246700488', TOLERANCE = 35;                      // mètres
const r = await fetch(`https://geo.api.gouv.fr/epcis/${EPCI}/communes?fields=nom,code,mairie,contour&format=json`);
if (!r.ok) throw new Error(`API Géo : ${r.status}`);
const flat = ([lon, lat]) => [lon * 111320 * Math.cos(48.58 * Math.PI / 180), lat * 111320];
function simplify(pts) {                                       // Douglas-Peucker
  if (pts.length < 3) return pts;
  const [ax, ay] = flat(pts[0]), [bx, by] = flat(pts.at(-1)), l = Math.hypot(bx - ax, by - ay);
  let far = 0, max = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const [x, y] = flat(pts[i]), d = l ? Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / l : Math.hypot(x - ax, y - ay);
    if (d > max) { max = d; far = i; }
  }
  return max > TOLERANCE ? [...simplify(pts.slice(0, far + 1)).slice(0, -1), ...simplify(pts.slice(far))] : [pts[0], pts.at(-1)];
}
const n = v => +v.toFixed(4);
const rows = (await r.json()).sort((a, b) => a.nom.localeCompare(b.nom, 'fr')).map(({ nom, code, mairie, contour }) => {
  const rings = contour.type === 'Polygon' ? [contour.coordinates[0]] : contour.coordinates.map(p => p[0]);
  return `  { code: '${code}', nom: ${JSON.stringify(nom)}, lat: ${n(mairie.coordinates[1])}, lon: ${n(mairie.coordinates[0])},\n    contour: ${JSON.stringify(rings.map(ring => simplify(ring).map(p => p.map(n))))} },`;
});
await writeFile(new URL('../shared/src/communes.ts', import.meta.url), `// Fichier généré par tools/communes.mjs, ne pas modifier à la main. Source : API Géo, Licence Ouverte 2.0.
export interface Commune { code: string; nom: string; lat: number; lon: number;
  /** Anneaux extérieurs, en [longitude, latitude] */
  contour: [number, number][][] }
export const COMMUNES: Commune[] = [
${rows.join('\n')}
];
`);
console.log(`${rows.length} communes`);
