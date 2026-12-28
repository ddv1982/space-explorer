import { audioManager } from '@/systems/AudioManager';
import { cinematicButton, filmButtons, relabel } from '@/ui/cinematic';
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
  const eyebrow = h('small', {}, log);
  const caption = h('p', { className: 'crossing__caption', 'aria-live': 'polite' });
  const label = h('div', { className: 'crossing__label', 'aria-hidden': 'true' });
  const hint = h('span', { className: 'crossing__hint' });
  const gauge = h('div', { className: 'crossing__progress' });
  const stay = cinematicButton('Keep flying', 'R', () => {
    stay.hidden = true;
    repeat?.();
  });
  stay.hidden = true;
  const buttons = filmButtons(
    layer,
    action,
    skip,
    (paused) => {
      root.toggleAttribute('data-paused', paused);
      pause(paused);
    },
    stay
  );
  const root = h(
    'section',
    { className: 'crossing', 'aria-label': title },
    h('header', {}, h('div', {}, eyebrow, heading), buttons.freeze),
    label,
    h('footer', {}, radio.node, caption, h('div', { className: 'crossing__controls' }, hint, stay, buttons.skip)),
    gauge
  );
  layer.append(root);
  return {
    root,
    skip: buttons.skip,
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
        label.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%)`;
      }
    },
    title(text: string, context = log) {
      eyebrow.textContent = context;
      if (heading.textContent !== text) {
        heading.textContent = text;
        root.setAttribute('aria-label', text);
      }
    },
    progress(t: number) {
      if (root.dataset.film === 'title' && t >= 0.1) root.dataset.film = 'playing';
      gauge.style.transform = `scaleX(${Math.min(1, t)})`;
    },
    extend(available: boolean) {
      if (stay.hidden === available) stay.hidden = !available;
    },
    action(text: string) {
      delete root.dataset.film;
      audioManager.speech.stop();
      radio.node.hidden = true;
      relabel(buttons.skip, text);
    },
    destroy() {
      buttons.destroy();
      audioManager.speech.clear();
      layer.remove();
    },
  };
}
