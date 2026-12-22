import { startBattle } from '../game/battle';
import { startStroll } from '../game/stroll';

export interface Mode {
  id: string; nom: string; desc: string;
  /** Contre des bots : on choisit leur niveau */
  bots?: boolean;
  /** Texte du bouton de départ */
  action: string;
  /** Lance la partie. Un mode sans `start` est affiché « Bientôt » et ne peut pas être choisi */
  start?: () => void;
}
/** Modes proposés à l'accueil, dans l'ordre d'affichage. Le premier mode jouable est choisi au départ. */
export const MODES: Mode[] = [
  { id: 'survie', nom: 'Survie', desc: "Seul contre des vagues d'oiseaux-drones de plus en plus dures.", bots: true, action: 'Combattre', start: startBattle },
  { id: 'balade', nom: 'Balade', desc: 'Strasbourg en vol libre, sans ennemis.', action: "S'envoler", start: startStroll },
  { id: 'coop', nom: 'Coop', desc: 'De 2 à 4 joueurs pour tenir les vagues ensemble.', action: 'Combattre' },
  { id: 'equipes', nom: 'Match par équipes', desc: 'À 6 contre 6, première équipe à 50 éliminations.', action: 'Combattre' },
  { id: 'royale', nom: 'Battle royale', desc: 'Une seule vie, 16 oiseaux et une zone qui rétrécit.', action: 'Combattre' },
];
