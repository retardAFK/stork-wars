import { startMove as start, type MoveKind } from '@stork-wars/shared';
import { tone } from '../effects/audio';
import { order } from '../online/orders';
import { S, world } from './state';
import { toast } from '../ui/toast';

/** Figure demandée par le joueur */
export function startMove(kind: MoveKind) {
  if (S.mode !== 'play' || S.move || S.dash || S.perch || S.down) return;
  if (S.game === 'coop' ? !order('move', S.charges.n > 0 && kind) : !start(world, S, kind)) { tone(180, 0.12, 0.08); toast('Figures en recharge', 700); }
}
