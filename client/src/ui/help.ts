// Aide en vol : montre les touches réellement attribuées, sur l'appareil utilisé
import { device, hint, prefs, type Action } from '../game/bindings';
import { S } from '../game/state';
import { $ } from './dom';

const kbd = (...a: Action[]) => a.map(x => `<kbd>${hint(x)}</kbd>`).join(' ');
export function renderHelp() {
  const pad = device === 'pad', stroll = S.game === 'balade';
  const rows: [string, string][] = [
    ['Diriger', pad ? '<kbd>Stick gauche</kbd>' : kbd('up', 'left', 'down', 'right')],
    ['Turbo', kbd('turbo')],
    ['Figures', pad ? '<kbd>Stick droit</kbd>' : prefs.doubleTap ? 'direction ×2' : `${kbd('figure')} + direction`],
    ['Freiner / piquer', pad ? `${kbd('slow')} (+ bas)` : kbd('slow', 'dive')],
    ...(stroll ? [['Se poser / repartir', kbd('power')], ['Migration (vol rapide)', kbd('decoy')], ['Claquer du bec', kbd('missile')], ['Carte et téléportation', kbd('map')]] : [
      ["Plumes d'acier", kbd('guns')], ['Plume-missile', kbd('missile')], ['Leurres / pouvoir', kbd('decoy', 'power')], ['Changer de cible', kbd('target')], ...(S.game === 'coop' || S.game === 'equipes' ? [['Signaler un ennemi', kbd('ping')]] : []),
    ]) as [string, string][],
    ...(stroll && !pad ? [['Regarder autour', 'glisser']] as [string, string][] : []),
    ['Vue / pause', kbd('view', 'pause')],
    ...(pad ? [] : [['Son / cette aide', kbd('mute', 'help')]]) as [string, string][],
  ];
  $('help').innerHTML = rows.map(([a, b]) => `<div><span>${a}</span><span>${b}</span></div>`).join('');
  document.querySelectorAll<HTMLElement>('[data-hint]').forEach(e => e.textContent = device === 'touch' ? '' : hint(e.dataset.hint as Action));
}
addEventListener('bindings', renderHelp);
