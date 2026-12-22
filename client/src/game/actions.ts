// Armes et pouvoir du joueur. Les effets communs à toutes les machines sont dans events.ts.
import { CLAW_REACH, dropDecoys as drop, fireGuns as guns, fireMissiles, usePower } from '@stork-wars/shared';
import { order } from '../online/orders';
import { S, world } from './state';
import { aimCone } from './targeting';
import { toast } from '../ui/toast';

export const fireGuns = () => guns(world, S, aimCone());
export function fireMissile() {
  if (S.mode !== 'play' || S.down) return;
  if (S.game === 'coop' ? !order('missile', S.missiles > 0) : !fireMissiles(world, S)) toast('Plus de missiles : recharge en cours', 900);
}
export function dropDecoys() { if (S.mode === 'play' && !S.down) S.game === 'coop' ? order('decoy', S.decoys > 0) : drop(world, S); }
export function special() {
  if (S.mode !== 'play' || S.down || S.spCd > 0) return;
  const reach = S.kind !== 'faucon' || (!S.move && !!S.target && S.target.pos.distanceTo(S.pos) < CLAW_REACH);
  if (!(S.game === 'coop' ? order('power', reach) : usePower(world, S)) && !S.move) toast(`Serres : vise une cible à moins de ${CLAW_REACH} m`, 1400);
}
