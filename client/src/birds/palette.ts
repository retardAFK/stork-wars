import { type Species } from './models';

/** Couleur des tuyères, des traînées et des tirs de chaque oiseau */
export const GLOW: Record<Species | 'ace', number> = {
  cigogne: 0xffa347, faucon: 0x8fe3ff, chouette: 0x8df06a, coq: 0xffd36b, corbeau: 0xff5a2a, vautour: 0xff8a2a, ace: 0xff2a2a,
};
