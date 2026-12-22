// Équilibrage : parties bots contre bots au-dessus de la vraie ville. node tools/duels.mjs [parties par ligne] [niveaux|oiseaux|survie|versus]
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { BIRDS, GRID, Royale, SKILLS, Teams, arenaAt, duel, gridHeights, seeded, survival } from '../shared/src/index.ts';

const part = process.argv[3], N = Number(process.argv[2]) || 24, kinds = Object.keys(BIRDS), levels = Object.keys(SKILLS);
const maps = [0, 1, 2].map(i => gridHeights(gunzipSync(readFileSync(new URL(`../client/public/heights/${i}.bin`, import.meta.url))), 0, 0));
if (GRID.n ** 2 !== gunzipSync(readFileSync(new URL('../client/public/heights/0.bin', import.meta.url))).length) throw new Error('Grilles à refaire : node tools/bake-heights.mjs');
const runs = f => Array.from({ length: N }, (_, i) => f(maps[i % maps.length], i + 1));
const mean = (l, f) => l.reduce((s, x) => s + f(x), 0) / l.length, pct = x => `${Math.round(x * 100)} %`.padStart(5);
function line(name, l) {
  console.log(name.padEnd(30), `gagne ${pct(mean(l, r => r.winner === 0))}`, `sans vainqueur ${pct(mean(l, r => r.winner === null))}`, `durée ${mean(l, r => r.seconds).toFixed(0).padStart(4)} s`,
    `plumes au but ${pct(mean(l, r => r.hits) / mean(l, r => r.shots))}`, `missiles au but ${pct(mean(l, r => r.missileHits) / (mean(l, r => r.launched) || 1))}`, `sortie max ${Math.max(...l.map(r => r.maxOut)).toFixed(0)} m`, l.some(r => r.broken) ? 'CASSÉ' : '');
}
if (!part || part === 'niveaux') {
  console.log('Niveaux, 4 contre 4');
  for (const [a, b] of [['normal', 'facile'], ['difficile', 'normal'], ['difficile', 'facile'], ['normal', 'normal']]) line(`${a} contre ${b}`, runs((h, s) => duel(h, { level: a, birds: kinds }, { level: b, birds: kinds }, s)));
  console.log('Équipes de 6'); line('6 contre 6', runs((h, s) => duel(h, { level: 'normal', birds: [...kinds, 'faucon', 'cigogne'] }, { level: 'normal', birds: [...kinds, 'faucon', 'cigogne'] }, s)));
}
if (!part || part === 'oiseaux') {
  console.log('Oiseaux, 1 contre 1, niveau normal');
  for (const a of kinds) for (const b of kinds) if (a < b) line(`${a} contre ${b}`, runs((h, s) => duel(h, { level: 'normal', birds: [a] }, { level: 'normal', birds: [b] }, s)));
}
if (!part || part === 'survie') {
  console.log('Survie jouée par un bot normal');
  for (const level of levels) for (const kind of kinds) {
    const l = runs((h, s) => survival(h, level, kind, s)), t = l.flatMap(r => r.times);
    console.log(`${level}, ${kind}`.padEnd(30), `vagues ${mean(l, r => r.waves).toFixed(1).padStart(4)} (${Math.min(...l.map(r => r.waves))} à ${Math.max(...l.map(r => r.waves))})`, `durée d'une vague ${mean(t, x => x).toFixed(0).padStart(3)} s, au plus ${Math.max(0, ...t).toFixed(0)} s`, `bloquées ${l.filter(r => r.stuck).length}`);
}
}
if (!part || part === 'versus') {
  console.log('Versus, joué par des bots');
  for (const [name, Mode] of [['6 contre 6', Teams], ['battle royale', Royale]]) for (const level of levels) {
    const l = Array.from({ length: N }, (_, i) => {
      const a = i % 3, c = arenaAt(a), g = new Mode({ arena: { x: c.x, z: c.z, r: 900 }, height: gridHeights(gunzipSync(readFileSync(new URL(`../client/public/heights/${a}.bin`, import.meta.url))), c.x, c.z), level, random: seeded(i + 1) });
      Object.defineProperty(g, 'humans', { get: () => [{ f: { dead: false } }] }); g.fill();   // va au bout sans joueur
      const start = performance.now(); while (!g.over) g.step(); return { g, s: g.tick / 30, ms: (performance.now() - start) / g.tick };
    });
    const wins = Object.fromEntries(kinds.map(k => [k, 0])); for (const { g } of l) for (const p of g.players.values()) wins[p.kind] += name === '6 contre 6' ? p.kills : p.place === 1;
    console.log(`${name}, ${level}`.padEnd(30), `durée ${mean(l, r => r.s).toFixed(0).padStart(4)} s (${Math.min(...l.map(r => r.s)).toFixed(0)} à ${Math.max(...l.map(r => r.s)).toFixed(0)})`, `calcul ${mean(l, r => r.ms).toFixed(2)} ms par pas`, name === '6 contre 6' ? 'éliminations' : 'victoires', JSON.stringify(wins));
  }
}
