import { COMMUNES } from './communes.ts';

// Les 14 lieux du mode Balade et le repérage dans les communes

export const INSEE = new Set(COMMUNES.map(c => c.code));

/** Identifiant, nom, latitude, longitude */
export const PLACES: [string, string, number, number][] = [
  ['cathedrale', 'Cathédrale Notre-Dame', 48.58189, 7.75102], ['petite-france', 'Petite France et Ponts couverts', 48.5803, 7.7390],
  ['kleber', 'Place Kléber', 48.5836, 7.7458], ['gare', 'Gare centrale', 48.5851, 7.7345],
  ['republique', 'Place de la République', 48.5873, 7.7535], ['universite', 'Palais universitaire', 48.5847, 7.7625],
  ['parlement', 'Parlement européen', 48.59710, 7.76870], ['orangerie', "Parc de l'Orangerie", 48.5921, 7.7746],
  ['citadelle', 'Parc de la Citadelle', 48.5768, 7.7738], ['deux-rives', 'Jardin des Deux Rives', 48.56903, 7.80257],
  ['meinau', 'Stade de la Meinau', 48.56000, 7.75486], ['zenith', 'Zénith', 48.5933, 7.6871],
  ['pourtales', 'Château de Pourtalès', 48.6083, 7.8002], ['aeroport', "Aéroport d'Entzheim", 48.54012, 7.62789],
];
/** Emprise du photomaillage : sud, nord, ouest, est */
export const METROPOLE = { s: 48.434, n: 48.703, w: 7.537, e: 7.897 };
/** Commune qui contient ce point, d'après les contours simplifiés */
export const communeAt = (lat: number, lon: number) => COMMUNES.find(c => c.contour.some(ring => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > lat) !== (yj > lat) && lon < (xj - xi) * (lat - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}));
