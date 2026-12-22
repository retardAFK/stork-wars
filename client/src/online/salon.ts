// Écran du salon en ligne : partie rapide, salon privé avec un code, équipage, départ
import { ARENES, BIRDS, CODE_LETTERS, CODE_SIZE, COOP, SKILLS, cleanName, type BirdKind, type Level, type Lobby, type Result, type Seat, type Snapshot } from '@stork-wars/shared';
import { toMenu } from '../game/battle';
import { S } from '../game/state';
import { $ } from '../ui/dom';
import { focusFirst, registerScreen } from '../ui/nav';
import { toast } from '../ui/toast';
import { endCoop, receive, setSeats, showResult, startCoop } from './coop';
import { createPrivate, explain, joinCode, joinQuick, type Room } from './net';

const NAME = 'stork-wars-pseudo', nom = $<HTMLInputElement>('nom'), code = $<HTMLInputElement>('code'), zone = $<HTMLSelectElement>('salon-zone'), niveau = $<HTMLSelectElement>('salon-niveau');
let room: Room | null = null, lobby: Lobby | null = null, busy = false, flying = false;
let home: { pickBird: (k: BirdKind) => void; pickArena: (i: number) => void } | null = null;
/** L'accueil prête ses choix d'oiseau et de zone */
export const bindHome = (h: NonNullable<typeof home>) => { home = h; };
try { nom.value = localStorage.getItem(NAME) ?? ''; } catch {}
ARENES.forEach(([n], i) => zone.append(new Option(n, String(i))));
for (const [k, s] of Object.entries(SKILLS)) niveau.append(new Option(s.nom, k));

const say = (text: string) => { $('salon-etat').textContent = text; };
/** Ouvre le salon. `invite` : code reçu dans un lien */
export function openSalon(invite = '') {
  $('salon').hidden = false; if (invite) code.value = invite;
  $('salon-choix').classList.toggle('invite', !!invite); $('rejoindre-btn').classList.toggle('big', !!invite); $('rejoindre-btn').textContent = invite ? 'Rejoindre' : 'Rejoindre un ami';
  say(invite ? 'On t’invite dans ce salon. Choisis ton pseudo.' : ''); draw(); if (!invite) focusFirst();
  if (!nom.value) nom.focus();
}
async function enter(how: 'rapide' | 'prive' | 'code') {
  if (busy) return;
  const wanted = code.value.trim().toUpperCase(); if (how === 'code' && wanted.length !== CODE_SIZE) { say(`Un code de salon a ${CODE_SIZE} lettres.`); return code.focus(); }
  nom.value = cleanName(nom.value); try { localStorage.setItem(NAME, nom.value); } catch {}
  busy = true; say('Connexion…'); draw();
  const o = { nom: nom.value, kind: S.kind, arena: +$<HTMLSelectElement>('arena').value, level: S.level };
  try {
    const r = how === 'rapide' ? await joinQuick(o) : how === 'prive' ? await createPrivate(o) : await joinCode(wanted, o);
    busy = false; if ($('salon').hidden) return void r.leave();   // parti entre-temps
    attach(r); say('');
  } catch (e) { busy = false; openSalon(); say(explain(e)); }   // une invitation périmée laisse le choix des autres façons de jouer
}
function attach(r: Room) {
  room = r; flying = false;
  const mine = (f: (m: never) => void) => (m: unknown) => { if (room === r) f(m as never); };
  r.onMessage('salon', mine((l: Lobby) => {
    lobby = l; setSeats(l.seats); draw();
    const me = l.seats.find(s => s.id === r.sessionId);
    if (me?.fighter && !flying) { flying = true; home?.pickBird(me.kind); home?.pickArena(l.arena); $('salon').hidden = true; startCoop(r); }
  }));
  r.onMessage('s', mine((s: Snapshot) => receive(s)));
  r.onMessage('fin', mine((f: Result) => { flying = false; showResult(f); }));
  r.onDrop(() => { if (room === r) say('Connexion perdue, on te reconnecte…'); });
  r.onReconnect(() => { if (room === r) say(''); });
  r.onError(() => {});
  r.onLeave(() => {
    if (room !== r) return;
    room = lobby = null; endCoop(); const playing = flying; flying = false;
    if (S.mode !== 'menu') toMenu(true);
    $('salon').hidden = false; draw(); say('La liaison avec le serveur est coupée.'); if (playing) toast('Partie interrompue : connexion perdue', 2600);
  });
}
function quit() { const r = room; room = lobby = null; flying = false; endCoop(); void r?.leave(); }
addEventListener('accueil', quit);
function close() { if (room) { quit(); say(''); return draw(); } $('salon').hidden = true; }
registerScreen('salon', { back: close });
/** Depuis le bilan : retour au salon, prêt pour une nouvelle partie */
export function playAgain() { toMenu(true); $('salon').hidden = false; if (room) room.send('pret'); draw(); }

function draw() {
  const inside = !!room; $('salon-choix').hidden = inside; $('salon-attente').hidden = !inside; $('salon-fermer').textContent = inside ? 'Quitter le salon' : 'Retour';
  for (const id of ['rapide', 'creer', 'rejoindre-btn']) $<HTMLButtonElement>(id).disabled = busy;
  if (!room || !lobby) return;
  const l = lobby, host = l.host === room.sessionId, ready = l.seats.filter(s => s.ready && !s.away).length, chief = l.seats.find(s => s.id === l.host);
  $('salon-code').textContent = l.code; $('salon-genre').textContent = l.open ? 'Partie rapide' : 'Salon privé';
  $('equipage').replaceChildren(...Array.from({ length: COOP.max }, (_, i) => seat(l.seats[i])));
  zone.value = String(l.arena); niveau.value = l.level; zone.disabled = niveau.disabled = !host || l.playing;
  const go = $<HTMLButtonElement>('partir'); go.hidden = l.open || !host || l.playing; go.disabled = ready < COOP.min;
  $('salon-depart').textContent = l.playing ? 'Une partie est en cours…' : l.start !== null ? `Départ dans ${l.start} s` : ready < COOP.min ? 'Il faut être au moins deux. Partage le code ou le lien.' : host ? '' : `${chief?.nom ?? 'L’hôte'} donne le départ.`;
}
function seat(s: Seat | undefined) {
  const li = document.createElement('li'); if (!s) { li.className = 'libre'; li.textContent = 'Place libre'; return li; }
  const me = s.id === room?.sessionId, pic = document.createElement('canvas'), from = document.querySelector<HTMLCanvasElement>(`#birds canvas[data-kind=${s.kind}]`); pic.width = 320; pic.height = 200; if (from) pic.getContext('2d')!.drawImage(from, 0, 0);
  const text = (tag: string, t: string) => Object.assign(document.createElement(tag), { textContent: t });
  li.classList.toggle('moi', me); li.classList.toggle('absent', s.away || !s.ready);
  li.append(pic, text('strong', s.nom), text('span', s.away ? 'Reconnexion…' : !s.ready ? 'Regarde le bilan' : me ? 'Toi' : BIRDS[s.kind].nom));
  if (me && !s.fighter) {
    const kinds = Object.keys(BIRDS) as BirdKind[], b = text('button', BIRDS[s.kind].nom) as HTMLButtonElement; b.title = 'Changer d’oiseau'; b.ariaLabel = `Ton oiseau : ${BIRDS[s.kind].nom}. Changer`;
    b.onclick = () => { const k = kinds[(kinds.indexOf(s.kind) + 1) % kinds.length]; home?.pickBird(k); room?.send('oiseau', k); refocus = true; }; li.lastElementChild!.replaceWith(b);
    if (refocus) { refocus = false; queueMicrotask(() => b.focus()); }
  }
  return li;
}
let refocus = false;
$('rapide').onclick = () => void enter('rapide'); $('creer').onclick = () => void enter('prive');
$<HTMLFormElement>('rejoindre').onsubmit = e => { e.preventDefault(); void enter('code'); };
code.oninput = () => { code.value = [...code.value.toUpperCase()].filter(c => CODE_LETTERS.includes(c)).join('').slice(0, CODE_SIZE); };
$('partir').onclick = () => room?.send('partir'); $('salon-fermer').onclick = close;
zone.onchange = niveau.onchange = () => room?.send('reglage', { arena: +zone.value, level: niveau.value as Level });
$('partager').onclick = async () => {
  const url = new URL(location.href); url.search = `?salon=${lobby?.code}`; url.hash = '';
  try { if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: 'Stork Wars', text: `Rejoins mon escadrille : salon ${lobby?.code}`, url: url.href }); else { await navigator.clipboard.writeText(url.href); say('Lien copié. Envoie-le à tes amis.'); } }
  catch (e) { if ((e as Error).name !== 'AbortError') say(url.href); }
};
