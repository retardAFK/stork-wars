// Records de la Survie, un par niveau. Celui d'avant les niveaux compte pour « Normal ».
import { type Level } from '@stork-wars/shared';

const OLD = 'ailes-acier-record', key = (l: Level) => `stork-wars-record-${l}`;
export function bestOf(l: Level) { try { return Number(localStorage.getItem(key(l)) ?? (l === 'normal' ? localStorage.getItem(OLD) : 0)) || 0; } catch { return 0; } }
export function saveBest(l: Level, score: number) { try { localStorage.setItem(key(l), String(score)); } catch {} }
