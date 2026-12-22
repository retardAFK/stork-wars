import { ARENES, BIRDS, type BirdKind, type BirdSpec } from '@stork-wars/shared';
import { toLocal } from '../engine/geo';
import { hcache } from '../engine/heights';
import { pickBird } from '../game/player';
import { S } from '../game/state';
import { $ } from './dom';

ARENES.forEach(([n], i) => $('arena').append(new Option(n, String(i))));
function setArena(i: number) { const [, lat, lon] = ARENES[i]; S.arena.copy(toLocal(lat, lon, 0)); }
setArena(0);
const arena = $<HTMLSelectElement>('arena');
arena.onchange = () => { setArena(+arena.value); hcache.clear(); };

for (const [k, b] of Object.entries(BIRDS) as [BirdKind, BirdSpec][]) {
  const el = document.createElement('button'); el.dataset.k = k;
  el.innerHTML = `<strong>${b.nom}</strong><span>${b.desc}</span><em>${b.stats}</em>`;
  el.onclick = () => pickBird(k); $('birds').append(el);
}
pickBird('cigogne');
