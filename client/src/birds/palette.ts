import { type BirdKind } from '@stork-wars/shared';

export type PaletteName = BirdKind | 'corbeau' | 'vautour' | 'rouge';
/** Armure, parties sombres, accents, lueur */
export const PALETTE: Record<PaletteName, [number, number, number, number]> = {
  cigogne: [0xe9e6de, 0x23262e, 0xe8532a, 0xffb347], faucon: [0x4a6c9e, 0x1b2336, 0xd6a548, 0xffd34d], chouette: [0x8f897a, 0x302e2a, 0xc9bd9f, 0x4de1ff],
  corbeau: [0x25252c, 0x0e0e12, 0x60606c, 0xff2a2a], vautour: [0x54413a, 0x201816, 0xa8734a, 0xff3b1f], rouge: [0x8c2228, 0x1c090b, 0xe0ac46, 0xff2a2a],
};
