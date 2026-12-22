import { ACTIONS, autoFire, bindKey, bindPad, keyMap, keyName, padMap, padName, prefs, resetBindings, savePrefs, type Action } from '../game/bindings';
import { $ } from './dom';
import { captureButton, focusFirst, registerScreen } from './nav';

const NO_PAD: Action[] = ['left', 'right', 'up', 'down', 'figure'];
let stop: (() => void) | null = null;
function listen(btn: HTMLButtonElement, a: Action, kind: 'key' | 'pad') {
  stop?.(); btn.textContent = kind === 'key' ? 'Touche ?' : 'Bouton ?'; btn.classList.add('wait');
  const done = () => { captureButton(null); removeEventListener('keydown', onKey, true); stop = null; render(); (document.querySelector(`#binds [data-a="${a}"][data-k="${kind}"]`) as HTMLElement | null)?.focus(); };
  const onKey = (e: KeyboardEvent) => {
    e.preventDefault(); e.stopPropagation();
    if (kind === 'key' && e.code !== 'Escape' && !bindKey(a, e.code)) { btn.textContent = 'Déjà prise'; return; }
    done();
  };
  stop = done;
  addEventListener('keydown', onKey, true);
  captureButton(i => { if (kind === 'pad' && i !== null) bindPad(a, i); done(); });
}
function render() {
  for (const [id, v] of [['set-double', prefs.doubleTap], ['set-auto', autoFire()], ['set-vibrate', prefs.vibrate]] as const) $<HTMLInputElement>(id).checked = v;
  $('binds').replaceChildren(...(Object.keys(ACTIONS) as Action[]).map(a => {
    const row = document.createElement('div'), name = document.createElement('span'); name.textContent = ACTIONS[a]; row.append(name);
    for (const kind of ['key', 'pad'] as const) {
      if (kind === 'pad' && NO_PAD.includes(a)) { row.append(Object.assign(document.createElement('small'), { textContent: a === 'figure' ? 'stick droit' : 'stick gauche' })); continue; }
      const b = document.createElement('button'); b.dataset.a = a; b.dataset.k = kind;
      b.textContent = kind === 'key' ? keyName(keyMap[a][0]) : padName(padMap[a]) || '–';
      b.setAttribute('aria-label', `${ACTIONS[a]}, ${kind === 'key' ? 'clavier' : 'manette'} : ${b.textContent}`);
      b.onclick = () => listen(b, a, kind); row.append(b);
    }
    return row;
  }));
}
let from: HTMLElement | null = null;
function open() { from = document.activeElement as HTMLElement; render(); const s = $('settings'); s.hidden = false; focusFirst(); s.scrollTop = 0; }
function close() { stop?.(); $('settings').hidden = true; dispatchEvent(new Event('bindings')); from?.focus(); }
document.querySelectorAll<HTMLElement>('#settings-open, [data-open=settings]').forEach(b => b.onclick = open);
$('settings-close').onclick = close; registerScreen('settings', { back: close });
$('settings-reset').onclick = () => { resetBindings(); render(); };
$<HTMLInputElement>('set-double').onchange = e => { prefs.doubleTap = (e.target as HTMLInputElement).checked; savePrefs(); };
$<HTMLInputElement>('set-auto').onchange = e => { prefs.autoFire = (e.target as HTMLInputElement).checked; savePrefs(); };
$<HTMLInputElement>('set-vibrate').onchange = e => { prefs.vibrate = (e.target as HTMLInputElement).checked; savePrefs(); };
