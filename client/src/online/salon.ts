// Écran du salon en ligne : partie rapide, salon privé avec un code, équipage, départ
import { ARENES, BIRDS, CODE_LETTERS, CODE_SIZE, GAMES, SKILLS, TEAMS, cleanName, type BirdKind, type GameId, type Level, type Lobby, type Result, type Seat, type Snapshot } from '@stork-wars/shared';
import { toMenu } from '../game/battle';
import { S } from '../game/state';
import { $ } from '../ui/dom';
import { focusFirst, registerScreen } from '../ui/nav';
import { toast } from '../ui/toast';
import { endMatch, receive, setSeats, showResult, startMatch } from './match';
import { createPrivate, explain, joinCode, joinQuick, type Room } from './net';

const NAME = 'stork-wars-pseudo', nom = $<HTMLInputElement>('nom'), code = $<HTMLInputElement>('code'), zone = $<HTMLSelectElement>('salon-zone'), niveau = $<HTMLSelectElement>('salon-niveau');
const TEXTS: Record<GameId, { nom: string; rapide: string; seul: string }> = {
  coop: { nom: 'Coop', rapide: 'Tu voles avec les premiers joueurs qui cherchent une partie.', seul: 'Il faut être au moins deux. Partage le code ou le lien.' },
  equipes: { nom: 'Match par équipes', rapide: 'À 6 contre 6, première équipe à 50 éliminations. Des bots tiennent les places libres.', seul: '' },
  royale: { nom: 'Battle royale', rapide: '16 oiseaux, une seule vie. Des bots tiennent les places libres.', seul: '' },
};
let mode: GameId = 'coop';
/** Met l'écran aux couleurs du mode choisi, ou de celui du salon rejoint */
function show(m: GameId) { mode = m; $('salon-titre').textContent = TEXTS[m].nom; $('salon-texte').textContent = TEXTS[m].rapide; $('salon-bots').textContent = m === 'coop' ? 'Ennemis' : 'Bots'; }
let room: Room | null = null, lobby: Lobby | null = null, busy = false, flying = false;
let home: { pickBird: (k: BirdKind) => void; pickArena: (i: number) => void } | null = null;
/** L'accueil prête ses choix d'oiseau et de zone */
export const bindHome = (h: NonNullable<typeof home>) => { home = h; };
try { nom.value = localStorage.getItem(NAME) ?? ''; } catch {}
ARENES.forEach(([n], i) => zone.append(new Option(n, String(i))));
for (const [k, s] of Object.entries(SKILLS)) niveau.append(new Option(s.nom, k));

const say = (text: string) => { $('salon-etat').textContent = text; };
/** Ouvre le salon d'un mode. `invite` : code reçu dans un lien */
export function openSalon(m: GameId = mode, invite = '') {
  show(m);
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
    const r = how === 'rapide' ? await joinQuick(mode, o) : how === 'prive' ? await createPrivate(mode, o) : await joinCode(wanted, o);
    busy = false; if ($('salon').hidden) return void r.leave();   // parti entre-temps
    attach(r); say('');
  } catch (e) { busy = false; openSalon(); say(explain(e)); }   // une invitation périmée laisse le choix des autres façons de jouer
}
function attach(r: Room) {
  room = r; flying = false;
  const mine = (f: (m: never) => void) => (m: unknown) => { if (room === r) f(m as never); };
  r.onMessage('salon', mine((l: Lobby) => {
    lobby = l; setSeats(l); show(l.mode); draw();
    const me = l.seats.find(s => s.id === r.sessionId);
    if (me?.fighter && !flying) { flying = true; home?.pickBird(me.kind); home?.pickArena(l.arena); $('salon').hidden = true; startMatch(r, l.mode); }
  }));
  r.onMessage('s', mine((s: Snapshot) => receive(s)));
  r.onMessage('fin', mine((f: Result) => { flying = false; showResult(f); }));
  r.onDrop(() => { if (room === r) say('Connexion perdue, on te reconnecte…'); });
  r.onReconnect(() => { if (room === r) say(''); });
  r.onError(() => {});
  r.onLeave(() => {
    if (room !== r) return;
    room = lobby = null; endMatch(); const playing = flying; flying = false;
    if (S.mode !== 'menu') toMenu(true);
    $('salon').hidden = false; draw(); say('La liaison avec le serveur est coupée.'); if (playing) toast('Partie interrompue : connexion perdue', 2600);
  });
}
function quit() { const r = room; room = lobby = null; flying = false; endMatch(); void r?.leave(); }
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
  const { min } = GAMES[l.mode]; crew(l);
  zone.value = String(l.arena); niveau.value = l.level; zone.disabled = niveau.disabled = !host || l.playing;
  const go = $<HTMLButtonElement>('partir'); go.hidden = l.open || !host || l.playing; go.disabled = ready < min;
  $('salon-depart').textContent = l.playing ? l.mode === 'royale' ? 'Une partie est en cours. Tu joueras la suivante.' : 'Une partie est en cours…' : l.start !== null ? `Départ dans ${l.start} s` : ready < min ? TEXTS[l.mode].seul : host ? '' : `${chief?.nom ?? 'L’hôte'} donne le départ.`;
}
/** Équipage : quatre places en Coop, deux colonnes en équipes, une grille en battle royale. Les bots sont comptés, pas dessinés. */
function crew(l: Lobby) {
  const box = $('equipage'), li = (cls: string, text: string) => Object.assign(document.createElement('li'), { className: cls, textContent: text }); box.dataset.mode = l.mode;
  if (l.mode === 'coop') return box.replaceChildren(...Array.from({ length: GAMES.coop.max }, (_, i) => seat(l.seats[i])));
  const more = (n: number) => n > 0 ? [li('libre', `+ ${n} bot${n > 1 ? 's' : ''}`)] : [];
  if (l.mode === 'royale') return box.replaceChildren(...l.seats.map(seat), ...more(GAMES.royale.max - l.seats.length));
  const me = l.seats.find(s => s.id === room?.sessionId);
  box.replaceChildren(...[0, 1].map(t => {
    const col = document.createElement('li'), list = document.createElement('ul'), team = l.seats.filter(s => s.team === t); col.className = 'camp';
    const head = document.createElement('header'); head.append(Object.assign(document.createElement('strong'), { textContent: `Ligne ${'AB'[t]}` })); col.append(head, list); list.append(...team.map(seat), ...more(TEAMS.size - team.length));
    if (me && me.team !== t && !me.fighter && team.length < TEAMS.size) { const b = Object.assign(document.createElement('button'), { textContent: 'Changer d’équipe' }); b.onclick = () => room?.send('equipe'); head.append(b); }
    return col;
  }));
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
  const url = new URL(location.href); url.search = `?salon=${lobby?.code}&mode=${mode}`; url.hash = '';
  try { if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: 'Stork Wars', text: `${TEXTS[mode].nom} : rejoins-moi, salon ${lobby?.code}`, url: url.href }); else { await navigator.clipboard.writeText(url.href); say('Lien copié. Envoie-le à tes amis.'); } }
  catch (e) { if ((e as Error).name !== 'AbortError') say(url.href); }
};
