// Hauteurs de la ville autour d'une zone de combat, préparées par tools/bake-heights.mjs

/** Grille carrée centrée sur la zone : `n` mailles de `step` mètres par côté ; un octet vaut une hauteur en mètres, plus `zero` */
export const GRID = { step: 4, n: 524, zero: 50 };
/** Hauteur du sol ou du toit en un point, ou null si elle est inconnue */
export type HeightAt = (x: number, z: number) => number | null;

/** Lit une grille du nord au sud et d'ouest en est ; (cx, cz) est le centre de la zone */
export function gridHeights(cells: Uint8Array, cx: number, cz: number): HeightAt {
  const { step, n, zero } = GRID, x0 = cx - n * step / 2, z0 = cz - n * step / 2;
  return (x, z) => {
    const i = Math.floor((x - x0) / step), j = Math.floor((z - z0) / step);
    if (i < 0 || j < 0 || i >= n || j >= n) return null;
    const v = cells[j * n + i]; return v ? v - zero : null;
  };
}
