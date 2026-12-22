// Fil des éliminations, en haut de l'écran : qui a abattu qui
import { $ } from './dom';

const MOST = 4, LIFE = 6000;
/** `killer` vaut null si la zone a eu raison de l'oiseau. `won` et `lost` : le joueur est l'un des deux. */
export function feed(killer: string | null, prey: string, won: boolean, lost: boolean) {
  const el = document.createElement('div'), text = (tag: string, t: string) => Object.assign(document.createElement(tag), { textContent: t });
  el.className = won ? 'won' : lost ? 'lost' : ''; el.append(text('b', killer ?? 'La zone'), text('i', '✕'), text('span', prey));
  $('feed').append(el); while ($('feed').childElementCount > MOST) $('feed').firstElementChild!.remove();
  setTimeout(() => el.remove(), LIFE);
}
