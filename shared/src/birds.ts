export type BirdKind = 'cigogne' | 'faucon' | 'chouette';
export interface BirdSpec {
  nom: string; hp: number; cruise: number; boost: number; turn: number; gunRate: number; gunDmg: number;
  missiles: number; salvo: number; sp: string; cd: number; dur: number; radius: number; desc: string; stats: string;
}
export const BIRDS: Record<BirdKind, BirdSpec> = {
  cigogne: { nom: 'Cigogne blindée', hp: 170, cruise: 28, boost: 46, turn: 1.3, gunRate: 6, gunDmg: 7.5, missiles: 8, salvo: 2, sp: 'Blindage', cd: 20, dur: 5, radius: 3.2,
    desc: 'Lente mais très solide. Tire deux plumes-missiles à la fois. Pouvoir : bouclier.', stats: 'Vitesse  ■■□□\nCoque    ■■■■\nManiab.  ■■□□' },
  faucon: { nom: 'Faucon', hp: 100, cruise: 36, boost: 68, turn: 1.75, gunRate: 11, gunDmg: 4.8, missiles: 4, salvo: 1, sp: 'Serres', cd: 9, dur: 2.5, radius: 2.4,
    desc: 'Le plus rapide. Pouvoir : fond sur la cible et la déchire avec ses serres.', stats: 'Vitesse  ■■■■\nCoque    ■■□□\nManiab.  ■■■■' },
  chouette: { nom: 'Chouette', hp: 90, cruise: 30, boost: 54, turn: 1.65, gunRate: 8, gunDmg: 6.2, missiles: 4, salvo: 1, sp: 'Éclipse', cd: 18, dur: 6, radius: 2.4,
    desc: 'Furtive. Pouvoir : disparaît des radars, les ennemis ne peuvent plus viser.', stats: 'Vitesse  ■■■□\nCoque    ■□□□\nManiab.  ■■■□' },
};
