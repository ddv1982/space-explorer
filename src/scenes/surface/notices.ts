import type { Line } from '@/config/story/chapters';
import { audioManager } from '@/systems/AudioManager';
import { captionMs } from '@/systems/narrative/dialogue';
import { h } from '@/ui/dom';
import { receiver } from '../cinematics/radio';

export function notices(layer: HTMLElement, panel: HTMLElement) {
  const radio = receiver();
  layer.append(radio.node);
  let remaining = 0;
  function clear() {
    if (!radio.node.hidden) audioManager.speech.stop();
    radio.node.hidden = panel.hidden = true;
    remaining = 0;
  }
  return {
    clear,
    get speaking() {
      return !radio.node.hidden;
    },
    get quiet() {
      return !!panel.hidden && !!radio.node.hidden;
    },
    note(name: string, body: string, duration = 6) {
      clear();
      panel.replaceChildren(h('strong', {}, name), h('span', {}, body));
      panel.hidden = false;
      remaining = duration;
    },
    speak(line: Line) {
      panel.hidden = true;
      radio.speak(line);
      remaining = captionMs(line) / 1000;
    },
    tick(dt: number) {
      if (remaining <= 0) return;
      remaining -= dt;
      if (remaining <= 0) {
        if (audioManager.speech.speaking) remaining = 0.25;
        else clear();
      }
    },
  };
}
