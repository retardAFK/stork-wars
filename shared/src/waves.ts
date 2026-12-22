// Composition des vagues
import { type FoeType } from './foes.ts';

export function waveList(n: number): FoeType[] {
  if (n === 1) return ['corbeau', 'corbeau', 'corbeau'];
  if (n === 2) return ['corbeau', 'corbeau', 'corbeau', 'corbeau', 'corbeau'];
  if (n % 3 === 0) return ['boss', ...Array<FoeType>(Math.min(1 + n / 3, 5)).fill('corbeau')];
  return [...Array<FoeType>(Math.min(2 + n, 8)).fill('corbeau'), ...Array<FoeType>(Math.min(Math.floor((n - 1) / 3), 3)).fill('vautour')];
}
