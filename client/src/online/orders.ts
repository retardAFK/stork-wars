// Actions demandées en ligne, à joindre à la prochaine commande envoyée au serveur
import { type Command } from '@stork-wars/shared';

type Order = Pick<Command, 'missile' | 'decoy' | 'power' | 'move'>;
let next: Order = {};
/** Note une action si elle est possible ; rend vrai si elle l'est */
export function order<K extends keyof Order>(what: K, value: Order[K] | false) { if (value) next[what] = value; return !!value; }
export function takeOrders() { const o = next; next = {}; return o; }
