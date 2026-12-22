// Hauteurs de la ville, dans les mêmes fichiers que ceux du jeu
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { arenaAt, gridHeights, type HeightAt } from '@stork-wars/shared';

const dir = ['../heights/', '../../client/public/heights/'].map(d => new URL(d, import.meta.url)).find(d => existsSync(d));
const cache = new Map<number, HeightAt>();
export function heights(arena: number): HeightAt {
  let h = cache.get(arena);
  if (!h) { const c = arenaAt(arena); cache.set(arena, h = gridHeights(gunzipSync(readFileSync(new URL(`${arena}.bin`, dir))), c.x, c.z)); }
  return h;
}
