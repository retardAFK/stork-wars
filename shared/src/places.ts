import { COMMUNES } from './communes.ts';

// Les 14 lieux du mode Balade et le repérage dans les communes

export const INSEE = new Set(COMMUNES.map(c => c.code));

/** Identifiant, nom, latitude, longitude */
export const PLACES: [string, string, number, number][] = [
  ['cathedrale', 'Cathédrale Notre-Dame', 48.58189, 7.75102], ['kleber', 'Place Kléber', 48.58348, 7.74578],
  ['vauban', 'Ponts couverts et barrage Vauban', 48.57975, 7.73810], ['gare', 'Gare centrale', 48.58504, 7.73422],
  ['republique', 'Place de la République', 48.58771, 7.75390], ['parlement', 'Parlement européen', 48.59710, 7.76870],
  ['orangerie', "Parc de l'Orangerie", 48.59260, 7.77640], ['meinau', 'Stade de la Meinau', 48.56000, 7.75486],
  ['deuxrives', 'Passerelle des Deux Rives', 48.56903, 7.80257], ['zenith', 'Zénith (Eckbolsheim)', 48.59330, 7.68710],
  ['aeroport', "Aéroport d'Entzheim", 48.54012, 7.62789], ['achard', 'Lac Achard (Illkirch)', 48.52979, 7.69758],
  ['pourtales', 'Château de Pourtalès', 48.60847, 7.79990], ['fortrapp', 'Fort Rapp (Reichstett)', 48.63998, 7.75555],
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
