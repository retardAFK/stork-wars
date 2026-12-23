import { TEAMS } from '@stork-wars/shared';
import { phone } from '../engine/device';
import { bestOf } from '../game/record';
import { S, allies, foes, isVersus, versus } from '../game/state';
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
/** Équipiers : nom, coque, et ce qui leur arrive */
function drawTeam() {
  const el = $('team'); el.hidden = S.game !== 'coop' && S.game !== 'equipes' || !allies.length; if (el.hidden) return;
  while (el.childElementCount > allies.length) el.lastElementChild!.remove();
  while (el.childElementCount < allies.length) el.insertAdjacentHTML('beforeend', '<div class="mate"><b></b><small></small><div class="bar"><i></i></div></div>');
  allies.forEach((a, i) => {
    const [name, note, bar] = el.children[i].children as unknown as HTMLElement[], hp = a.down ? a.down.save : Math.max(0, a.hp / a.max), fill = bar.firstElementChild as HTMLElement;
    name.textContent = a.name; note.textContent = a.down ? a.down.out ? 'hors combat' : `à relever, ${Math.ceil(a.down.bleed)} s` : a.away ? 'pilote auto' : String(a.kills);
    el.children[i].classList.toggle('down', !!a.down); fill.style.width = `${hp * 100}%`; fill.style.backgroundColor = a.down ? '#ffc83d' : hp > 0.3 ? '#57c7ff' : '#e33a22';
  });
}
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
/** Score des équipes, ou survivants et zone ; à droite, le bilan du joueur */
function drawVersus() {
  const g = versus.royale; $('stops').hidden = true;
  $('wave').textContent = g ? `${g.alive} en course` : `Nous ${versus.score[0]} · Eux ${versus.score[1]}`;
  $('left').textContent = !g ? `Premier à ${TEAMS.goal} · ${clock(versus.left)}` : g.zone.r < 2 ? 'Plus d’abri !' : g.closing ? `La zone se referme : ${g.left} s` : `La zone bouge dans ${g.left} s`;
  $('score').textContent = String(S.kills); $('best').textContent = `éliminé${S.kills > 1 ? 's' : ''}`;
}
export function updateHud() {
  if (S.game === 'balade') {
    $('team').hidden = true;
    $('wave').textContent = here; $('left').textContent = progress();
    $('alt').textContent = S.perch?.down ? 'posé' : `${Math.max(0, Math.round(S.pos.y - S.ground))} m${phone ? '' : ' du sol'} · ${Math.round(S.speed * 3.6)} km/h`;
    return updateGauges();
  }
  if (isVersus()) drawVersus(); else {
    $('left').textContent = foes.length ? `${foes.length} ennemi${foes.length > 1 ? 's' : ''} en vol` : `Prochaine vague dans ${Math.ceil(Math.max(0, S.next ?? 0))}`;
    $('wave').textContent = `Vague ${Math.max(1, S.wave)}`;
    drawStops();
    $('score').textContent = String(S.score);
    $('best').textContent = S.game === 'coop' || phone ? `${S.kills} abattu${S.kills > 1 ? 's' : ''}${phone ? '' : ' par toi'}` : `record ${Math.max(bestOf(S.level), S.score)}`;
  }
  drawTeam();
  $('alt').textContent = `${Math.max(0, Math.round(S.pos.y - S.ground))} m${phone ? '' : ' du sol'} · ${Math.round(S.speed * 3.6)} km/h${phone ? '' : ` · coque ${Math.ceil(S.hp)}/${S.spec.hp}`}`;
  const hp = S.hp / S.spec.hp, bar = $('hpbar').firstElementChild as HTMLElement;
  bar.style.width = `${hp * 100}%`; bar.style.backgroundColor = hp > 0.5 ? '#57c7ff' : hp > 0.25 ? '#ffc83d' : '#e33a22';
  [...$('mis').children].forEach((b, i) => b.classList.toggle('on', i < S.missiles));
  [...$('decs').children].forEach((b, i) => b.classList.toggle('on', i < S.decoys));
  ($('spbar').firstElementChild as HTMLElement).style.width = `${(1 - S.spCd / S.spec.cd) * 100}%`;
  stock('n-missile', S.missiles); stock('n-decoy', S.decoys);
  ring('spring', 1 - S.spCd / S.spec.cd);
  updateGauges();
}
/** Sur téléphone, le stock se lit sur le bouton, et la recharge sur l'anneau qui l'entoure */
function stock(id: string, n: number) { const el = $(id); el.textContent = String(n); el.parentElement!.classList.toggle('empty', n <= 0); }
function ring(id: string, k: number) { $(id).style.setProperty('--k', `${Math.round(Math.max(0, Math.min(1, k)) * 100)}%`); }
function updateGauges() {
  const turbo = $('turbobar').firstElementChild as HTMLElement;
  turbo.style.width = `${S.turbo.charge}%`; turbo.classList.toggle('on', S.boost); ring('turboring', S.turbo.charge / 100);
  [...$('moves').children].forEach((b, i) => b.classList.toggle('on', i < S.charges.n));
}
