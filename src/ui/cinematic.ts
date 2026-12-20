import { h, shortcut } from './dom';

export function cinematicButton(
  label: string,
  binding: 'Enter' | 'Escape' | 'Escape P' | 'R' | 'E',
  action: () => void,
  style = 'crossing__action'
) {
  const button = shortcut(
    h('button', { type: 'button', className: 'ui-btn cinema-key ' + style }, label),
    binding,
    binding.startsWith('Escape') ? 'Esc' : binding
  );
  button.onclick = (event) => {
    // A pointer click must not redirect the next Enter to Pause. Keep deliberate Tab focus.
    if (event.detail) button.blur();
    else button.animate([{ filter: 'brightness(1.24)' }, { filter: 'none' }], { duration: 150 });
    action();
  };
  return button;
}

// Preserve the shortcut and the native button when an action changes mid-shot.
export function relabel(button: HTMLButtonElement, label: string) {
  button.firstChild!.nodeValue = label;
}

export function advanceKey(event: KeyboardEvent, button: HTMLButtonElement) {
  if (event.code === 'Enter' && !(event.target instanceof HTMLButtonElement)) {
    event.preventDefault();
    button.click();
  }
}

export function filmButtons(
  layer: HTMLElement,
  label: string,
  advance: () => void,
  pause: (paused: boolean) => void,
  stay?: HTMLButtonElement
) {
  let paused = false;
  let focused: HTMLElement | null = null;
  function toggle() {
    paused = !paused;
    // Hiding or disabling a focused action can redirect the next Enter to Skip.
    if (paused) focused = layer.querySelector(':focus');
    relabel(freeze, paused ? 'Resume' : 'Pause');
    if (stay) stay.disabled = paused;
    pause(paused);
    if (!paused && document.activeElement === document.body) focused?.focus();
  }
  const freeze = cinematicButton('Pause', 'Escape', toggle);
  const skip = cinematicButton(label, 'Enter', () => {
    // Some advances start another shot in the same scene.
    if (paused) toggle();
    advance();
  });
  function key(e: KeyboardEvent) {
    if (e.repeat || layer.hidden || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.code === 'KeyR' && stay && !stay.hidden) stay.click();
    if (e.code === 'Escape') {
      e.preventDefault();
      freeze.click();
    }
    advanceKey(e, skip);
  }
  window.addEventListener('keydown', key);
  return { freeze, skip, destroy: () => window.removeEventListener('keydown', key) };
}
