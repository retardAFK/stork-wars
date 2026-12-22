// Empreinte des règles et des messages communs. Le jeu et le serveur ne se parlent que si elle est la même des deux côtés.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';

const hash = createHash('sha256');
for (const dir of ['../shared/src/', '../server/src/']) {
  const at = new URL(dir, import.meta.url);
  for (const f of readdirSync(at).filter(f => f.endsWith('.ts') && !f.endsWith('.test.ts')).sort()) hash.update(f).update(readFileSync(new URL(f, at), 'utf8').replaceAll('\r', ''));
}
export const VERSION = hash.digest('hex').slice(0, 12);
