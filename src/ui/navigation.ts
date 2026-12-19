import { focusTarget } from './focus';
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

// For choices that require confirmation, keep one Tab stop while browsing.
// Leaving the row restores the saved selection without applying a preview.
export function choiceRow(row: HTMLElement) {
  const buttons = Array.from(row.querySelectorAll<HTMLButtonElement>('button:enabled:not([hidden])'));
  function sync(focus?: EventTarget | null) {
    const active = focus ?? buttons.find((button) => button.getAttribute('aria-pressed') === 'true') ?? buttons[0];
    for (const button of buttons) button.tabIndex = button === active ? 0 : -1;
  }
  row.addEventListener('focusin', (e) => sync(e.target));
  row.addEventListener('focusout', () => sync());
  row.addEventListener('click', () => sync());
  sync();
}

function measure(element: HTMLElement) {
  const { left, top, width, height } = element.getBoundingClientRect();
  return { element, x: left + width / 2, y: top + height / 2, height };
}

const controls = 'button:enabled, input:enabled, summary, a[href]';

// WebKit can skip buttons on Tab. Follow the menu's Tab stops in DOM order,
// leaving the browser in charge at either end unless a modal is open.
function tabWithin(root: HTMLElement, event: KeyboardEvent) {
  const from = document.activeElement;
  const stops = Array.from(root.querySelectorAll<HTMLElement>(controls)).filter(
    (el) => el.tabIndex >= 0 && el.offsetHeight && !el.closest('[inert]')
  );
  if (!stops.length) return;
  const index = stops.indexOf(from as HTMLElement);
  const next = index + (event.shiftKey ? -1 : 1);
  if (!stops[next] && !from?.closest('dialog, [aria-modal=true]')) return;
  event.preventDefault();
  event.stopPropagation();
  (stops[next] ?? stops[event.shiftKey ? stops.length - 1 : 0]).focus();
}

// Only preview buttons may activate on a focus move. Purchases, settings and
// launches always wait for an explicit confirmation.
export function navigate(root: HTMLElement, previews?: HTMLElement) {
  let column: number | undefined;
  let lastX: number | undefined;
  const reset = () => {
    column = undefined;
  };
  root.addEventListener('focusout', reset);
  root.addEventListener('pointerdown', reset);
  function move(event: KeyboardEvent, code = direction(event)) {
    if (event.code === 'Tab' && !event.altKey && !event.ctrlKey && !event.metaKey && !event.defaultPrevented) {
      return tabWithin(root, event);
    }
    if (!code) return;
    // Let the range handle horizontal arrows natively. A/D still navigate.
    if (
      event.target instanceof HTMLInputElement &&
      (event.target.type !== 'range' || event.code === 'ArrowLeft' || event.code === 'ArrowRight')
    )
      return;
    const from = document.activeElement;
    if (!(from instanceof HTMLElement) || !root.contains(from)) return;
    event.preventDefault();
    event.stopPropagation();

    // Measure on demand so responsive layouts and newly disabled actions take
    // effect on the next key, without a frame callback or a layout cache.
    const browsing = previews?.contains(from) ? previews : undefined;
    const items = [];
    for (const el of root.querySelectorAll<HTMLElement>(controls)) {
      if (el === from || el.closest('[inert]')) continue;
      // Return to the selected preview without silently changing ship, tab or world.
      if (!browsing && previews?.contains(el) && el.tabIndex < 0) continue;
      const item = measure(el);
      if (item.height) items.push(item);
    }
    const origin = measure(from);
    const vertical = code === 'ArrowUp' || code === 'ArrowDown';
    const x = origin.x === lastX && column !== undefined ? column : origin.x;
    // A scrollable group can extend behind the fixed footer. Finish its rows first.
    const group = browsing ?? from.closest('[data-nav-group]');
    const local = group ? items.filter((item) => group.contains(item.element)) : [];
    const next =
      from === root
        ? items.find((item) => item.element.tabIndex >= 0)
        : (focusTarget(origin, local, code, x) ?? focusTarget(origin, items, code, x));
    if (!next) return;
    next.element.focus();
    if (browsing?.contains(next.element)) next.element.click();
    // focusout resets the anchor on Tab, dismissal and horizontal moves.
    if (vertical && from !== root) {
      column = x;
      lastX = next.x;
    }
    audioManager.playUi('uiMove');
  }
  root.addEventListener('keydown', move);
  return move;
}
