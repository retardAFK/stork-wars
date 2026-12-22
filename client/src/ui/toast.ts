import { $ } from './dom';

let toastTimer: ReturnType<typeof setTimeout> | undefined;
export function toast(msg: string, ms = 2200) {
  $('toast').textContent = msg; $('toast').classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('show'), ms);
}
