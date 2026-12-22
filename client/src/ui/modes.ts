import { startBattle } from '../game/battle';
import { startStroll } from '../game/stroll';
import { serverState } from '../online/net';
import { openSalon } from '../online/salon';

export interface Mode {
  id: string; nom: string; desc: string;
  /** Contre des bots : on choisit leur niveau */
  bots?: boolean;
  /** Texte du bouton de départ */
  action: string;
  /** Lance la partie. Un mode sans `start` est affiché « Bientôt » et ne peut pas être choisi */
  start?: () => void;
  /** Mode en ligne : rend null s'il est jouable, ou ce qu'il faut afficher à la place */
  blocked?: () => Promise<string | null>;
}
const online = async () => ({ ok: null, absent: 'Bientôt', version: 'Mise à jour…' })[await serverState()];
/** Modes proposés à l'accueil, dans l'ordre d'affichage. Le premier mode jouable est choisi au départ. */
export const MODES: Mode[] = [
  { id: 'survie', nom: 'Survie', desc: "Seul contre des vagues d'oiseaux-drones de plus en plus dures.", bots: true, action: 'Combattre', start: startBattle },
  { id: 'balade', nom: 'Balade', desc: 'Strasbourg en vol libre, sans ennemis.', action: "S'envoler", start: startStroll },
  { id: 'coop', nom: 'Coop', desc: 'En ligne, de 2 à 4 joueurs.', bots: true, action: 'Jouer', start: () => openSalon(), blocked: online },
  { id: 'equipes', nom: 'Match par équipes', desc: 'À 6 contre 6, première équipe à 50 éliminations.', action: 'Combattre' },
  { id: 'royale', nom: 'Battle royale', desc: 'Une seule vie, 16 oiseaux et une zone qui rétrécit.', action: 'Combattre' },
];
