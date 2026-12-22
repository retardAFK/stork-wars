// Adresses des données externes. Celle du photomaillage n'est pas une API documentée : elle peut changer.

export const TILESET = 'https://s3.eu-west-2.wasabisys.com/ems-sgct-photomaillage/ODACIT/EMS_PM2022/tileset.json';
export const ignTileURL = (z: number, x: number, y: number) => 'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0' +
  '&LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2&STYLE=normal&FORMAT=image/png&TILEMATRIXSET=PM' +
  `&TILEMATRIX=${z}&TILEROW=${y}&TILECOL=${x}`;
/** Géocodage de la Géoplateforme (adresses, rues, communes et lieux) */
export const GEOCODE = 'https://data.geopf.fr/geocodage/search';
/** Plan IGN en tuiles vectorielles, pour la carte dessinée */
export const IGN_VECTOR = 'https://data.geopf.fr/tms/1.0.0/PLAN.IGN/{z}/{x}/{y}.pbf';
