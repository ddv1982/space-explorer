import { audioManager } from '@/systems/AudioManager';

const directions: Record<string, string> = {
  KeyA: 'ArrowLeft',
  KeyD: 'ArrowRight',
  KeyW: 'ArrowUp',
  KeyS: 'ArrowDown',
};

export const arrowCode = (code: string) => directions[code] ?? (code.startsWith('Arrow') ? code : undefined);
export function direction(event: KeyboardEvent) {
  if (event.altKey || event.metaKey || event.ctrlKey || event.defaultPrevented) return;
  return arrowCode(event.code);
}

// One Tab stop per choice strip. Only reversible previews follow focus.
// Settings (including reload-on-quality-change) always require confirmation.
export function choice(button: HTMLElement, active: boolean, attribute = 'aria-pressed') {
  button.tabIndex = active ? 0 : -1;
  button.setAttribute(attribute, String(active));
}

export function previewStrip(group: HTMLElement, vertical = false) {
  group.addEventListener('keydown', (event) => {
    const code = direction(event);
    if (!code || vertical !== (code === 'ArrowUp' || code === 'ArrowDown')) return;
    const items = Array.from(group.querySelectorAll<HTMLButtonElement>('button:enabled:not([hidden])'));
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    if (index < 0) return;
    event.preventDefault();
    event.stopPropagation();
    const step = code === 'ArrowDown' || code === 'ArrowRight' ? 1 : -1;
    const next = items[(index + step + items.length) % items.length];
    if (next !== items[index]) {
      next.focus();
      next.click();
      audioManager.playUi('uiMove');
    }
  });
}

// Read layout only on a navigation key. Respect the current breakpoint, hidden
// panels, disabled actions and native slider controls without per-frame polling.
export function navigate(root: HTMLElement) {
  root.addEventListener('keydown', (event) => {
    const code = direction(event);
    if (!code || event.target instanceof HTMLInputElement) return;
    const from = document.activeElement;
    if (!from || !root.contains(from)) return;
    event.preventDefault();
    event.stopPropagation();
    const horizontal = code === 'ArrowRight' || code === 'ArrowLeft';
    const sign = code === 'ArrowRight' || code === 'ArrowDown' ? 1 : -1;
    const a = from.getBoundingClientRect();
    let best: HTMLElement | undefined;
    let score = Infinity;
    for (const el of root.querySelectorAll<HTMLElement>('button:enabled, input:enabled, summary')) {
      if (el === from || el.closest('[inert]') || !el.getClientRects().length) continue;
      const b = el.getBoundingClientRect();
      if (from === root) {
        if (el.tabIndex >= 0) {
          best = el;
          break;
        }
        continue;
      }
      const dx = b.left + b.right - a.left - a.right;
      const dy = b.top + b.bottom - a.top - a.bottom;
      const forward = sign * (horizontal ? dx : dy);
      const side = Math.abs(horizontal ? dy : dx);
      if (forward < 2 || forward < side * 0.35) continue;
      const distance = forward + side * 2;
      if (distance < score) {
        best = el;
        score = distance;
      }
    }
    if (best) {
      best.focus();
      audioManager.playUi('uiMove');
    }
  });
}
