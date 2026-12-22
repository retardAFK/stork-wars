// Commandes du jeu : une action peut venir du clavier, de la manette ou de l'écran tactile
export type Action = 'left' | 'right' | 'up' | 'down' | 'turbo' | 'dive' | 'slow' | 'figure' | 'guns' | 'missile' | 'decoy' | 'power' | 'target' | 'ping' | 'view' | 'map' | 'pause' | 'mute' | 'help';

export const ACTIONS: Record<Action, string> = {
  left: 'Tourner à gauche', right: 'Tourner à droite', up: 'Monter', down: 'Descendre',
  turbo: 'Turbo', dive: 'Piqué', slow: 'Freiner', figure: 'Figure (avec une direction)',
  guns: "Plumes d'acier", missile: 'Plume-missile / claquer du bec', decoy: 'Leurres / migration', power: 'Pouvoir / se poser', target: 'Changer de cible', ping: 'Signaler un ennemi (en équipe)',
  view: 'Changer de vue', map: 'Carte', pause: 'Pause', mute: 'Couper le son', help: 'Aide',
};
/** La première touche est celle qu'on peut réattribuer ; les suivantes restent toujours actives */
const KEYS: Record<Action, string[]> = {
  left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'],
  turbo: ['Space'], dive: ['ShiftLeft', 'ShiftRight'], slow: ['KeyX'], figure: ['KeyC'],
  guns: ['KeyF', 'Mouse0'], missile: ['KeyR', 'Mouse2'], decoy: ['KeyG'], power: ['KeyE'], target: ['Tab'], ping: ['KeyT'],
  // la lettre M est à la place du point-virgule sur un clavier AZERTY
  view: ['KeyV'], map: ['Semicolon', 'KeyM'], pause: ['KeyP', 'Escape'], mute: ['KeyN'], help: ['KeyH'],
};
/** Numéros de boutons d'une manette standard. Sticks et figures sont fixes. */
const PAD: Partial<Record<Action, number>> = { turbo: 0, power: 1, decoy: 2, target: 3, ping: 12, view: 4, missile: 5, slow: 6, guns: 7, map: 8, pause: 9 };
const PAD_NAMES = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Vue', 'Menu', 'L3', 'R3', '↑', '↓', '←', '→', 'Guide'];

const STORE = 'stork-wars-reglages';
const saved = (() => { try { return JSON.parse(localStorage.getItem(STORE) || '{}') ?? {}; } catch { return {}; } })();
/** `autoFire` vaut null tant que le joueur n'a pas choisi : actif sur écran tactile seulement */
export const prefs = {
  doubleTap: saved.doubleTap !== false, vibrate: saved.vibrate !== false,
  autoFire: (typeof saved.autoFire === 'boolean' ? saved.autoFire : null) as boolean | null,
};
export const keyMap = structuredClone(KEYS), padMap = { ...PAD };
for (const a of Object.keys(ACTIONS) as Action[]) {
  if (typeof saved.keys?.[a] === 'string') keyMap[a][0] = saved.keys[a];
  if (a in PAD && Number.isInteger(saved.pad?.[a])) padMap[a] = saved.pad[a];
}
export function savePrefs() {
  const first = Object.fromEntries(Object.entries(keyMap).map(([a, k]) => [a, k[0]]));
  try { localStorage.setItem(STORE, JSON.stringify({ ...prefs, keys: first, pad: padMap })); } catch {}
}
/** Attribue une touche ; l'action qui l'utilisait reçoit l'ancienne en échange. Faux si la touche est réservée. */
export function bindKey(a: Action, code: string) {
  for (const [b, list] of Object.entries(keyMap) as [Action, string[]][]) {
    if (list.indexOf(code) > 0) return b === a;
    if (b !== a && list[0] === code) list[0] = keyMap[a][0];
  }
  keyMap[a][0] = code; savePrefs(); return true;
}
export function bindPad(a: Action, button: number) {
  for (const b of Object.keys(padMap) as Action[]) if (b !== a && padMap[b] === button) padMap[b] = padMap[a];
  padMap[a] = button; savePrefs();
}
export function resetBindings() {
  for (const a of Object.keys(KEYS) as Action[]) keyMap[a] = [...KEYS[a]];
  Object.assign(padMap, PAD); savePrefs();
}
export const actionOfKey = (code: string) => (Object.keys(keyMap) as Action[]).find(a => keyMap[a].includes(code));

// Noms des touches selon le clavier branché ; AZERTY si le navigateur ne sait pas le dire
const FIXED: Record<string, string> = { Space: 'Espace', ShiftLeft: 'Maj', ShiftRight: 'Maj', ControlLeft: 'Ctrl', ControlRight: 'Ctrl', AltLeft: 'Alt', AltRight: 'Alt Gr', Enter: 'Entrée', Escape: 'Échap', Backspace: 'Retour',
  ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Mouse0: 'clic', Mouse2: 'clic droit' };
const AZERTY: Record<string, string> = { KeyQ: 'A', KeyA: 'Q', KeyW: 'Z', KeyZ: 'W', Semicolon: 'M', KeyM: ',', Comma: ';' };
let layout: { get(code: string): string | undefined } | null = null;
(navigator as any).keyboard?.getLayoutMap?.().then((m: typeof layout) => { layout = m; dispatchEvent(new Event('bindings')); }).catch(() => {});
export const keyName = (code: string) => FIXED[code] ?? layout?.get(code)?.toUpperCase() ?? AZERTY[code] ?? code.replace(/^(Key|Digit)/, '');
export const padName = (i: number | undefined) => i === undefined ? '' : PAD_NAMES[i] ?? `Bouton ${i}`;

/** Dernier appareil utilisé : l'aide affiche ses touches, l'aide à la visée s'y adapte */
export let device: 'keys' | 'pad' | 'touch' = 'keys';
export function setDevice(d: typeof device) {
  if (d === device) return;
  device = d; document.body.dataset.device = d; dispatchEvent(new Event('bindings'));
}
export const hint = (a: Action) => device === 'pad' && padMap[a] !== undefined ? padName(padMap[a]) : keyName(keyMap[a][0]);
export const autoFire = () => prefs.autoFire ?? device === 'touch';
