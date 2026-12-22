export type BirdKind = 'cigogne' | 'faucon' | 'chouette' | 'coq';
export interface BirdSpec {
  nom: string; hp: number; cruise: number; turn: number; gunRate: number; gunDmg: number;
  missiles: number; salvo: number; sp: string; cd: number; dur: number; radius: number; desc: string; stats: string;
}
export const BIRDS: Record<BirdKind, BirdSpec> = {
  cigogne: { nom: 'Cigogne', hp: 185, cruise: 28, turn: 1.45, gunRate: 6, gunDmg: 8.5, missiles: 8, salvo: 2, sp: 'Blindage', cd: 20, dur: 5, radius: 3.2,
    desc: 'Lente mais très solide. Tire deux plumes-missiles à la fois. Pouvoir : un blindage qui absorbe les tirs.', stats: 'Vitesse  ■■□□\nCoque    ■■■■\nManiab.  ■■□□' },
  faucon: { nom: 'Faucon', hp: 95, cruise: 36, turn: 1.75, gunRate: 11, gunDmg: 4.4, missiles: 4, salvo: 1, sp: 'Serres', cd: 13, dur: 2.5, radius: 2.4,
    desc: 'Le plus rapide. Pouvoir : fond sur la cible et la déchire avec ses serres.', stats: 'Vitesse  ■■■■\nCoque    ■■□□\nManiab.  ■■■■' },
  chouette: { nom: 'Chouette', hp: 95, cruise: 30, turn: 1.65, gunRate: 8, gunDmg: 6.2, missiles: 4, salvo: 1, sp: 'Éclipse', cd: 18, dur: 6, radius: 2.4,
    desc: 'Furtive. Pouvoir : disparaît des radars, les ennemis ne peuvent plus viser.', stats: 'Vitesse  ■■■□\nCoque    ■□□□\nManiab.  ■■■□' },
  coq: { nom: 'Coq', hp: 125, cruise: 31, turn: 1.5, gunRate: 7, gunDmg: 6.4, missiles: 5, salvo: 1, sp: 'Chant', cd: 16, dur: 3, radius: 2.6,
    desc: 'Le soutien. Pouvoir : un chant qui répare la coque et dérègle les missiles ennemis.', stats: 'Vitesse  ■■□□\nCoque    ■■■□\nManiab.  ■■□□' },
};
