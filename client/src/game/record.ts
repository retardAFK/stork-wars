const BEST = 'ailes-acier-record';
export let best = 0; try { best = Number(localStorage.getItem(BEST)) || 0; } catch {}
export const saveBest = (score: number) => {
  best = score;
  try { localStorage.setItem(BEST, String(best)); } catch {}
};
