import { prefs, device } from './bindings';

/** Première manette branchée, où qu'elle soit dans la liste du navigateur */
export const getPad = (): Gamepad | null => [...(navigator.getGamepads?.() ?? [])].find(p => p?.connected) ?? null;
/** Vibration de la manette, ou du téléphone */
export function rumble(strength: number, ms: number) {
  if (!prefs.vibrate) return;
  if (device === 'pad') getPad()?.vibrationActuator?.playEffect('dual-rumble', { duration: ms, strongMagnitude: Math.min(1, strength), weakMagnitude: Math.min(1, strength * 0.7) }).catch(() => {});
  else if (device === 'touch') navigator.vibrate?.(Math.round(ms * Math.min(1, 0.3 + strength * 0.5)));
}
