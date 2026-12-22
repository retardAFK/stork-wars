// Fond de carte vectoriel : le Plan IGN redessiné en planche de bande dessinée, avec les vraies lignes de tram en rouge
import { Map as LibreMap, setWorkerUrl, type ExpressionSpecification as Expr, type LayerSpecification } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { IGN_VECTOR } from '../config';
import { latOf, lonOf } from './plan';

setWorkerUrl(workerUrl);
const INK = '#14121c', PAPER = '#ffffff', YELLOW = '#ffc83d', RED = '#e33a22', WATER = '#57c7ff', TREES = '#a8c47c';
/** Largeur qui grandit avec le zoom, en couples zoom, pixels */
const grow = (...s: number[]): Expr => ['interpolate', ['exponential', 1.5], ['zoom'], ...s] as unknown as Expr;
const symbo = (...starts: string[]): Expr => ['any', ...starts.map(s => ['==', ['slice', ['get', 'symbo'], 0, s.length], s])] as unknown as Expr;
const MAJOR = symbo('AUTOROU', 'BRET_AUTO', 'PRINCIPALE'), MEDIUM = symbo('REGIONALE', 'BRET_PRINCIPALE'), MINOR = ['!', ['any', MAJOR, MEDIUM]] as unknown as Expr;

type Extra = { minzoom?: number; filter?: Expr };
const layers: LayerSpecification[] = [{ id: 'papier', type: 'background', paint: { 'background-color': PAPER } }];
const fill = (id: string, from: string, color: string, extra: Extra = {}) => layers.push({ id, type: 'fill', source: 'ign', 'source-layer': from, paint: { 'fill-color': color }, ...extra });
const line = (id: string, from: string, color: string, width: number | Expr, extra: Extra = {}, dash?: number[]) =>
  layers.push({ id, type: 'line', source: 'ign', 'source-layer': from, layout: { 'line-join': 'round', 'line-cap': dash ? 'butt' : 'round' }, paint: { 'line-color': color, 'line-width': width, ...(dash && { 'line-dasharray': dash }) }, ...extra });
const text = (id: string, from: string, color: string, size: number, along: boolean, extra: Extra = {}) =>
  layers.push({ id, type: 'symbol', source: 'ign', 'source-layer': from, ...extra,
    layout: { 'text-field': ['get', 'texte'], 'text-font': ['Sofia Sans Condensed', 'sans-serif'], 'text-size': size, 'symbol-placement': along ? 'line' : 'point', 'text-max-width': 7 },
    paint: { 'text-color': color, 'text-halo-color': PAPER, 'text-halo-width': 2 } });

fill('ville', 'bati_zone_surf', '#ece8de');
layers.push({ id: 'decouvertes', type: 'fill', source: 'communes', paint: { 'fill-color': ['get', 'teinte'], 'fill-opacity': 0.5 } });
fill('bois', 'ocs_vegetation_surf', TREES);
layers.push({ id: 'bois-hachures', type: 'fill', source: 'ign', 'source-layer': 'ocs_vegetation_surf', paint: { 'fill-pattern': 'hachures' } });
line('rive', 'hydro_surf', INK, grow(10, 2, 16, 5)); line('riviere-encre', 'hydro_reseau', INK, grow(10, 1.8, 16, 7));
line('riviere', 'hydro_reseau', WATER, grow(10, 0.9, 16, 4.5)); fill('eau', 'hydro_surf', WATER);
line('bati-encre', 'bati_surf', INK, grow(13, 0.4, 17, 2.6), { minzoom: 13 });
fill('bati', 'bati_surf', '#cfd2dc', { minzoom: 12.5 });
fill('bati-public', 'bati_surf', '#f0a48f', { minzoom: 12.5, filter: symbo('BATI_PUBLIC', 'BATI_GARE', 'EGLISE', 'CHRETIEN', 'CHAPELLE', 'MAIRIE', 'CHATEAU', 'FORTIF', 'SYNAGOGUE', 'MOSQUEE') });
line('chemin', 'routier_chemin', '#8b8f9d', grow(13, 0.6, 17, 1.6), { minzoom: 13.5 }, [3, 2]);
// Routes : d'abord tous les traits d'encre, puis les aplats par-dessus
const ROADS = [['petites', MINOR, PAPER, [10, 0, 12, 0.6, 14, 2, 17, 12]], ['moyennes', MEDIUM, PAPER, [10, 0.8, 13, 2.6, 17, 17]], ['grandes', MAJOR, YELLOW, [10, 1.8, 13, 4.2, 17, 22]]] as const;
for (const from of ['routier_route', 'routier_route_sup']) {
  for (const [id, filter, , w] of ROADS) line(`${from}-${id}-encre`, from, INK, grow(...w.map((v, i) => i % 2 ? v + (v > 1.5 ? 2.2 : 0.4) : v)), { filter, minzoom: id === 'petites' ? 12 : 10 });
  for (const [id, filter, color, w] of ROADS) line(`${from}-${id}`, from, color, grow(...w), { filter, minzoom: id === 'petites' ? 13 : 10 });
}
const TRAM = symbo('TRANSPORT_URBAIN'), RAIL = ['!', TRAM] as unknown as Expr;
for (const from of ['ferre', 'ferre_sup']) {
  line(`${from}-rail`, from, INK, grow(10, 1.4, 16, 4), { filter: RAIL });
  line(`${from}-rail-blanc`, from, PAPER, grow(10, 0.6, 16, 2), { filter: RAIL }, [4, 4]);
  line(`${from}-tram-encre`, from, INK, grow(12, 5, 17, 10), { filter: TRAM });
}
for (const from of ['ferre', 'ferre_sup']) line(`${from}-tram`, from, RED, grow(12, 2.6, 17, 6), { filter: TRAM });
text('rues', 'toponyme_routier_odonyme_lin', INK, 14, true, { minzoom: 14.5 });
text('eaux', 'toponyme_hydro_lin', '#0b5f8f', 15, true, { minzoom: 11 });
text('quartiers', 'toponyme_localite_ponc', INK, 16, false, { minzoom: 13 });

function hatching() {
  const c = document.createElement('canvas'); c.width = c.height = 16; const g = c.getContext('2d')!;
  g.strokeStyle = 'rgba(20,18,28,.3)'; g.lineWidth = 2.2; for (const o of [-16, 0, 16]) { g.beginPath(); g.moveTo(o - 2, 18); g.lineTo(o + 18, -2); g.stroke(); }
  return g.getImageData(0, 0, 16, 16);
}
export interface Patch { teinte: string; contour: number[][][] }
/** Ouvre le fond dans `box`, avec les communes découvertes en couleur sous les rues et l'eau. `ready` est appelé quand il est dessiné : jusque-là, la carte garde son plan de secours. */
export function openBasemap(box: HTMLElement, found: Patch[], ready: () => void) {
  const map = new LibreMap({ container: box, interactive: false, attributionControl: false, fadeDuration: 0, center: [7.75, 48.58], zoom: 11, pixelRatio: Math.min(2, devicePixelRatio),
    style: { version: 8, sources: { ign: { type: 'vector', tiles: [IGN_VECTOR], minzoom: 0, maxzoom: 18 }, communes: { type: 'geojson', data: { type: 'FeatureCollection', features: found.map(({ teinte, contour }) => ({ type: 'Feature', properties: { teinte }, geometry: { type: 'MultiPolygon', coordinates: contour.map(r => [r]) } })) } } }, layers } });
  map.on('style.load', () => map.addImage('hachures', hatching(), { pixelRatio: 2 }));
  map.once('idle', () => { if (map.areTilesLoaded() && map.queryRenderedFeatures().length) ready(); });
  map.on('error', e => console.warn('Fond de carte', e.error?.message));
  let last = '';
  return {
    /** Cale le fond sur le centre (Mercator) et le zoom de la carte du jeu */
    follow(x: number, y: number, zoom: number) {
      const key = `${x},${y},${zoom},${box.clientWidth},${box.clientHeight}`; if (key === last) return; last = key;
      map.jumpTo({ center: [lonOf(x), latOf(y)], zoom: zoom - 1 }); if (map.loaded()) map.redraw();   // tuiles de 512 : un niveau d'écart
    },
    close() { map.remove(); },
  };
}
