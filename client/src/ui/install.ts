// Installation sur l'écran d'accueil, et passage à la dernière version : une application installée n'a pas de bouton « recharger »
import { phone } from '../engine/device';
import { modelsLoaded } from '../engine/city';
import { S } from '../game/state';
import { $ } from './dom';

declare const __BUILD__: string;
interface InstallEvent extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }

if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').then(r => r.update()).catch(e => console.warn('Mode hors connexion indisponible', e));

// Android et ordinateur : le navigateur prévient quand il peut installer. iPhone et iPad : seulement à la main, donc on montre comment faire.
const install = $<HTMLButtonElement>('install');
const installed = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || (navigator as { standalone?: boolean }).standalone === true;
const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let offer: InstallEvent | null = null;
if (!installed) {
  if (apple) install.hidden = false;
  addEventListener('beforeinstallprompt', e => {
    if (!phone) return;                                      // sur ordinateur, le navigateur a déjà son propre bouton
    e.preventDefault(); offer = e as InstallEvent; install.hidden = false;
  });
  addEventListener('appinstalled', () => { install.hidden = true; });
}
install.onclick = async () => {
  if (!offer) return $('howto').showPopover();
  const o = offer; offer = null; install.hidden = true;      // une proposition ne sert qu'une fois ; le navigateur en renvoie une autre s'il le veut
  await o.prompt();
};

// Nouvelle version en ligne ?
const update = $<HTMLButtonElement>('update'), TRIED = 'stork-wars-maj';
const idle = () => S.mode === 'menu' && $('salon').hidden;
const reload = () => location.reload();
update.onclick = reload;
async function onlineBuild() {
  try {
    const r = await fetch('./version.txt', { cache: 'no-store', signal: AbortSignal.timeout(6000) }), v = (await r.text()).trim();
    return r.ok && /^[0-9a-f]{40}$/.test(v) ? v : null;
  } catch { return null; }
}
/** `auto` : recharger tout de suite si on est à l'accueil, au lieu de proposer le bouton */
async function check(auto: boolean) {
  if (!__BUILD__) return;
  const v = await onlineBuild(); if (!v) return;
  update.hidden = v === __BUILD__; if (update.hidden || !auto || !idle()) return;
  try { if (sessionStorage.getItem(TRIED) === v) return; sessionStorage.setItem(TRIED, v); } catch { return; }   // jamais deux fois pour la même version
  reload();
}
// Le téléphone garde l'application en mémoire pendant des jours : on vérifie à chaque retour
let left = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) left = performance.now(); else void check(performance.now() - left > 60000);
});
setInterval(() => { if (!document.hidden && S.mode === 'menu') void check(false); }, 120000);
addEventListener('accueil', () => void check(false));

// Ouvert sans réseau : la ville est diffusée en continu, on repart dès que la connexion revient (message dans city.ts)
addEventListener('online', () => { if (!modelsLoaded && idle()) reload(); });
