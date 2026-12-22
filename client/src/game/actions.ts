// Armes et pouvoir du joueur. Les effets communs à toutes les machines sont dans events.ts.
import { CLAW_REACH, dropDecoys as drop, fireGuns as guns, fireMissiles, usePower } from '@stork-wars/shared';
import { S, world } from './state';
import { aimCone } from './targeting';
import { toast } from '../ui/toast';

export const fireGuns = () => guns(world, S, aimCone());
export function fireMissile() {
  if (S.mode === 'play' && !fireMissiles(world, S)) toast('Plus de missiles : recharge en cours', 900);
}
export function dropDecoys() { if (S.mode === 'play') drop(world, S); }
export function special() {
  if (S.mode !== 'play' || S.spCd > 0) return;
  if (!usePower(world, S) && !S.move) toast(`Serres : vise une cible à moins de ${CLAW_REACH} m`, 1400);
}
