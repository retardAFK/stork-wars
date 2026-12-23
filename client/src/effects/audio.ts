let ac: AudioContext | null = null, noise: AudioBuffer, windGain: GainNode | undefined, windFilter: BiquadFilterNode, master: GainNode | undefined, muted = false;
export function initAudio() {
  if (ac) { ac.resume(); return; }
  try {
    ac = new AudioContext(); master = ac.createGain(); master.gain.value = muted ? 0 : 0.8; master.connect(ac.destination);
    noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = ac.createBufferSource(); src.buffer = noise; src.loop = true;
    windFilter = ac.createBiquadFilter(); windFilter.type = 'lowpass'; windFilter.frequency.value = 400;
    windGain = ac.createGain(); windGain.gain.value = 0;
    src.connect(windFilter).connect(windGain).connect(master); src.start();
  } catch { ac = null; }
}
export function toggleMute() { muted = !muted; if (master) master.gain.value = muted ? 0 : 0.8; return muted; }
/** Bruit du vent selon la vitesse */
export function setWind(speed: number) { if (ac) { windGain!.gain.value = Math.min(0.22, speed / 300); windFilter.frequency.value = 200 + speed * 12; } }
export function stopWind() { if (windGain) windGain.gain.value = 0; }
export function burst(freq: number, dur: number, vol: number, type: BiquadFilterType = 'bandpass', freqEnd?: number, at = 0) {
  if (!ac || muted || vol < 0.005) return;
  const t = ac.currentTime + at, src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  src.buffer = noise; f.type = type; f.frequency.setValueAtTime(freq, t); if (freqEnd) f.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f).connect(g).connect(master!); src.start(t, Math.random()); src.stop(t + dur);
}
export function tone(freq: number, dur: number, vol: number, type: OscillatorType = 'square', at = 0, freqEnd?: number) {
  if (!ac || muted) return;
  const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); if (freqEnd) o.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(master!); o.start(t); o.stop(t + dur);
}
export const boom = (dist: number) => { const v = Math.min(1, 90 / Math.max(60, dist)); burst(700, 0.9, v, 'lowpass', 60); };
/** Coup porté : un claquement sec, qui passe par-dessus le bruit des tirs. Plus grave pour un missile. */
export const struck = (heavy: boolean) => {
  tone((heavy ? 900 : 1700) + Math.random() * 120, 0.07, 0.12, 'square', 0, heavy ? 420 : 1150); burst(heavy ? 1500 : 4200, 0.05, 0.3);
};
/** Ennemi abattu : deux notes qui montent */
export const downed = () => { tone(880, 0.09, 0.12, 'triangle', 0.05); tone(1320, 0.2, 0.13, 'triangle', 0.13); };
export const clang = () => { tone(1250 + Math.random() * 300, 0.09, 0.07); tone(2100, 0.06, 0.05, 'triangle'); };
