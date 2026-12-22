import { phone } from '../engine/device';
import { bestOf } from '../game/record';
import { S, foes } from '../game/state';
import { here, progress } from '../game/stroll';
import { $ } from './dom';

// Vague dessinée comme une ligne de tram : un arrêt par ennemi, rempli quand il est abattu
let wave = 0, total = 0;
function drawStops() {
  if (S.wave !== wave) { wave = S.wave; total = 0; }
  total = Math.max(total, foes.length);
  const el = $('stops'); el.hidden = !foes.length;
  if (el.childElementCount !== total) el.innerHTML = '<b></b>'.repeat(total);
  [...el.children].forEach((b, i) => b.classList.toggle('on', i < total - foes.length));
}
export function updateHud() {
  if (S.game === 'balade') {
    $('wave').textContent = here; $('left').textContent = progress();
    $('alt').textContent = S.perch?.down ? 'posé' : `${Math.max(0, Math.round(S.pos.y - S.ground))} m du sol · ${Math.round(S.speed * 3.6)} km/h`;
    return updateGauges();
  }
  $('left').textContent = foes.length ? `${foes.length} ennemi${foes.length > 1 ? 's' : ''} en vol` : `Prochaine vague dans ${Math.ceil(Math.max(0, S.next ?? 0))}`;
  $('wave').textContent = `Vague ${Math.max(1, S.wave)}`;
  drawStops();
  $('score').textContent = String(S.score);
  $('best').textContent = `record ${Math.max(bestOf(S.level), S.score)}`;
  $('alt').textContent = `${Math.max(0, Math.round(S.pos.y - S.ground))} m du sol · ${Math.round(S.speed * 3.6)} km/h${phone ? '' : ` · coque ${Math.ceil(S.hp)}/${S.spec.hp}`}`;
  const hp = S.hp / S.spec.hp, bar = $('hpbar').firstElementChild as HTMLElement;
  bar.style.width = `${hp * 100}%`; bar.style.backgroundColor = hp > 0.5 ? '#57c7ff' : hp > 0.25 ? '#ffc83d' : '#e33a22';
  [...$('mis').children].forEach((b, i) => b.classList.toggle('on', i < S.missiles));
  [...$('decs').children].forEach((b, i) => b.classList.toggle('on', i < S.decoys));
  ($('spbar').firstElementChild as HTMLElement).style.width = `${(1 - S.spCd / S.spec.cd) * 100}%`;
  updateGauges();
}
function updateGauges() {
  const turbo = $('turbobar').firstElementChild as HTMLElement;
  turbo.style.width = `${S.turbo.charge}%`; turbo.classList.toggle('on', S.boost);
  [...$('moves').children].forEach((b, i) => b.classList.toggle('on', i < S.charges.n));
}
