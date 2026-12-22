// Les 33 communes de l'Eurométropole et les 14 lieux du mode Balade

/** Code INSEE, nom, latitude et longitude du centre */
export const COMMUNES: [string, string, number, number][] = [
  ['67001', 'Achenheim', 48.5811, 7.6283], ['67043', 'Bischheim', 48.6140, 7.7530], ['67049', 'Blaesheim', 48.5053, 7.6090],
  ['67065', 'Breuschwickersheim', 48.5806, 7.6010], ['67118', 'Eckbolsheim', 48.5808, 7.6878], ['67119', 'Eckwersheim', 48.6811, 7.6969],
  ['67124', 'Entzheim', 48.5342, 7.6372], ['67131', 'Eschau', 48.4892, 7.7164], ['67137', 'Fegersheim', 48.4900, 7.6811],
  ['67152', 'Geispolsheim', 48.5156, 7.6483], ['67182', 'Hangenbieten', 48.5592, 7.6158], ['67204', 'Hœnheim', 48.6225, 7.7535],
  ['67212', 'Holtzheim', 48.5578, 7.6447], ['67218', 'Illkirch-Graffenstaden', 48.5292, 7.7108], ['67519', 'La Wantzenau', 48.6578, 7.8306],
  ['67247', 'Kolbsheim', 48.5608, 7.5868], ['67256', 'Lampertheim', 48.6519, 7.6997], ['67267', 'Lingolsheim', 48.5578, 7.6831],
  ['67268', 'Lipsheim', 48.4919, 7.6664], ['67296', 'Mittelhausbergen', 48.6142, 7.6932], ['67309', 'Mundolsheim', 48.6425, 7.7125],
  ['67326', 'Niederhausbergen', 48.6244, 7.7019], ['67343', 'Oberhausbergen', 48.6061, 7.6872], ['67350', 'Oberschaeffolsheim', 48.5861, 7.6508],
  ['67363', 'Osthoffen', 48.5859, 7.5570], ['67365', 'Ostwald', 48.5422, 7.7092], ['67378', 'Plobsheim', 48.4694, 7.7250],
  ['67389', 'Reichstett', 48.6483, 7.7550], ['67447', 'Schiltigheim', 48.6078, 7.7492], ['67471', 'Souffelweyersheim', 48.6347, 7.7419],
  ['67482', 'Strasbourg', 48.5819, 7.7510], ['67506', 'Vendenheim', 48.6697, 7.7122], ['67551', 'Wolfisheim', 48.5872, 7.6672],
];
export const INSEE = new Set(COMMUNES.map(c => c[0]));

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
export const METROPOLE = { s: 48.44, n: 48.70, w: 7.535, e: 7.86 };
