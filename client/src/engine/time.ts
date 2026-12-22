/** Temps de jeu en secondes et numéro d'image, figés pendant la pause */
export let T = 0;
export let frame = 0;
export function tick(dt: number) { T += dt; frame++; }
