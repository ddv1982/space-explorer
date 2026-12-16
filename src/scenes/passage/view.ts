import { audioManager } from '@/systems/AudioManager';
import { receiver } from '../cinematics/radio';
import { h, mountUiLayer } from '@/ui/dom';

export function crossingView(
  title: string,
  action: string,
  skip: () => void,
  pause: (active: boolean) => void,
  repeat?: () => void,
  log = 'KESTREL   /   FLIGHT LOG'
) {
  const radio = receiver();
  const layer = mountUiLayer();
  const heading = h('h1', { className: 'crossing__title' }, title);
  const caption = h('p', { className: 'crossing__caption', 'aria-live': 'polite' });
  const label = h('div', { className: 'crossing__label', 'aria-hidden': 'true' });
  const hint = h('span', { className: 'crossing__hint' });
  const gauge = h('div', { className: 'crossing__progress' });
  const stay = h('button', { type: 'button', className: 'ui-btn crossing__action', hidden: true }, 'Keep flying');
  stay.onclick = () => {
    stay.hidden = true;
    repeat?.();
  };
  const advance = h('button', { type: 'button', className: 'ui-btn crossing__action' }, action);
  const freeze = h('button', { type: 'button', className: 'ui-btn crossing__action' }, 'Pause');
  const root = h(
    'section',
    { className: 'crossing', 'aria-label': title },
    h('header', {}, h('div', {}, h('small', {}, log), heading), freeze),
    label,
    h('footer', {}, radio.node, caption, h('div', { className: 'crossing__controls' }, hint, stay, advance)),
    gauge
  );
  layer.append(root);
  function toggle() {
    const stopped = root.toggleAttribute('data-paused');
    freeze.textContent = stopped ? 'Resume' : 'Pause';
    if (!stopped) freeze.blur();
    advance.disabled = stopped;
    stay.disabled = stopped;
    pause(stopped);
  }
  freeze.onclick = toggle;
  advance.onclick = skip;
  function key(e: KeyboardEvent) {
    if (e.repeat || layer.hidden) return;
    if (e.code === 'KeyR' && !stay.hidden) stay.click();
    if (e.code === 'Escape') {
      e.preventDefault();
      toggle();
    }
    if (e.code === 'Enter' && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault();
      skip();
    }
  }
  window.addEventListener('keydown', key);
  return {
    speak: radio.speak,
    suspend(hidden: boolean) {
      layer.hidden = hidden;
    },
    say(message: string, instruction: string) {
      if (caption.textContent !== message) caption.textContent = message;
      if (hint.textContent !== instruction) hint.textContent = instruction;
    },
    identify(text: string, x = 0, y = 0) {
      if (label.textContent !== text) label.textContent = text;
      if (text) {
        label.style.left = x * 100 + '%';
        label.style.top = y * 100 + '%';
      }
    },
    title(text: string) {
      if (heading.textContent !== text) {
        heading.textContent = text;
        root.setAttribute('aria-label', text);
      }
    },
    progress(t: number) {
      gauge.style.transform = `scaleX(${Math.min(1, t)})`;
    },
    extend(available: boolean) {
      if (stay.hidden === available) stay.hidden = !available;
    },
    action(text: string) {
      audioManager.speech.stop();
      radio.node.hidden = true;
      advance.blur();
      advance.textContent = text;
    },
    destroy() {
      window.removeEventListener('keydown', key);
      audioManager.speech.clear();
      layer.remove();
    },
  };
}
