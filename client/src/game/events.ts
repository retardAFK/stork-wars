// Ce que le joueur voit et entend de ce qui se passe dans le combat
import { CROW, type Fighter, type GameEvent, type Vec } from '@stork-wars/shared';
import { burst, clang, downed, struck, tone } from '../effects/audio';
import { shout } from '../effects/comic';
import { dust, explode, fire, shockwave, sparks } from '../effects/particles';
import { V, rv } from '../engine/math';
import { gameOver } from './battle';
import { device, hint } from './bindings';
import { killFoe } from './foes';
import { HEAVY, markHit, markKill } from './marks';
import { rumble } from './pad';
import { S, foes, isVersus, online, world, type Foe, type Machine } from './state';
import { toast } from '../ui/toast';

const at = (p: Vec, up = 0) => V(p.x, p.y + up, p.z);
/** Volume selon la distance, 1 pour le joueur */
const near = (f: Fighter) => f === S ? 1 : Math.min(1, 45 / Math.max(45, S.pos.distanceTo(f.pos as Foe['pos'])));

function power(f: Fighter, lost: number) {
  const mine = f === S, say = mine || !isVersus() || f.team && S.pos.distanceTo(at(f.pos)) < 250 ? toast : () => {};   // à 16, on n'annonce que ce qui se passe tout près
  if (f.kind === 'faucon') return tone(500, 0.5, 0.15 * near(f), 'sawtooth', 0, 1600), mine || say(`${f.spec.nom} : serres dehors !`, 1200);
  if (f.kind === 'cigogne') return tone(220, 0.6, 0.18 * near(f), 'triangle', 0, 440), say(mine ? 'Blindage activé' : `${f.spec.nom} : blindage`, 1200);
  if (f.kind === 'chouette') return tone(900, 0.7, 0.12 * near(f), 'sine', 0, 180), say(mine ? 'Éclipse : tu as disparu des radars' : `${f.spec.nom} a disparu des radars`, 1600);
  for (let i = 0; i < 4; i++) shockwave(at(f.pos), 60 + i * 45, i % 2 ? 0xffffff : 0xffc83d, 0.5 + i * 0.22, 0.6);
  [[523, 0], [659, 0.13], [784, 0.26], [1047, 0.4]].forEach(([n, t], i) => tone(n, i === 3 ? 0.75 : 0.16, 0.13 * near(f), 'sawtooth', t, i === 3 ? 700 : n * 1.12));
  shout(at(f.pos, 6), 'COCORICO !', 9);
  if (mine) say(lost ? `Cocorico ! ${lost} missile${lost > 1 ? 's' : ''} déréglé${lost > 1 ? 's' : ''}` : 'Cocorico ! Coque réparée', 1500);
  else if (S.pos.distanceTo(at(f.pos)) < CROW.reach) say(`${f.spec.nom} : cocorico ! Verrouillage perdu`, 1500);
}
world.emit = (e: GameEvent) => {
  if (e.type === 'shot') {
    if (e.by === S) { fire.spawn(at(e.at), V(), 0xffe6a0, 1.6, 0.07); burst(2400, 0.06, 0.16); } else if (near(e.by) > 0.08) burst(500, 0.1, near(e.by) * 0.25);
  } else if (e.type === 'launch') {
    burst(900, 0.7, e.by === S ? 0.35 : 0.2, 'bandpass', 200);
    if (e.by === S) rumble(0.35, 90);
    if (e.target === S) { toast(device === 'touch' ? 'Missile ennemi !' : `Missile ennemi ! Leurres : ${hint('decoy')}`, 1300); tone(880, 0.12, 0.12); tone(880, 0.12, 0.12, 'square', 0.18); }
  } else if (e.type === 'decoy') {
    const back = at(e.decoy.v).setLength(12);
    for (let i = 0; i < 90; i++) fire.spawn(at(e.decoy.p), rv(26).add(back), i % 3 ? 0xcfe8ff : 0xffffff, 0.9, 1.2 + Math.random() * 2, { drag: 1.6, g: 3 });
    burst(3200, 0.35, 0.3 * near(e.by));
  } else if (e.type === 'power') power(e.by, e.lost);
  else if (e.type === 'move') {
    burst(700, 0.5, 0.22 * near(e.by), 'bandpass', 2200);
    if (!e.dodged) return;
    shout(at(e.by.pos, 4), 'ZIP !', 5);
    if (e.by === S) { toast('Missile esquivé !', 1100); tone(700, 0.25, 0.12, 'sine', 0, 1400); }
  } else if (e.type === 'hit') {
    if (e.who !== S) { (e.who as Machine).hit = 0.15; sparks(at(e.at), e.by === S ? 16 : 8); if (e.by === S) { markHit(e.who, e.dmg); struck(e.dmg > HEAVY); } return; }
    if (e.by === S) { S.hurt = Math.max(S.hurt, 0.5); return; }   // hors de la zone
    if (S.kind === 'cigogne' && S.spOn > 0) tone(300, 0.15, 0.08, 'triangle');
    S.hurt = Math.min(1, S.hurt + e.dmg / 22); S.shake = Math.min(1, S.shake + e.dmg / 30);
    rumble(e.dmg / 14, 140); sparks(S.pos, 5, 25); burst(1400, 0.12, 0.25);
  } else if (e.type === 'kill') {
    if (e.by === S && e.who !== S) { markKill(e.who); downed(); }
    if (foes.includes(e.who as Foe)) killFoe(e.who as Foe, e.by);
    else if (!online()) gameOver();
    else explode(at(e.who.pos), 1.1, e.who === S ? 'BOUM !' : 'KRAK !');
  }
  else if (e.type === 'claw') { sparks(at(e.who.pos), 50, 70); shout(at(e.who.pos), 'SKRITCH !', 9); clang(); clang(); if (e.by === S || e.who === S) S.shake = 0.6; }
  else if (e.type === 'boom') explode(at(e.at), 0.55);
  else dust(at(e.at));
};
