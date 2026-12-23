import type { Line } from '@/config/story/chapters';
import { audioManager } from '@/systems/AudioManager';
import { captionMs } from '@/systems/narrative/dialogue';
import { h } from '@/ui/dom';
import { receiver } from '../cinematics/radio';

export function notices(layer: HTMLElement, panel: HTMLElement) {
  const radio = receiver();
  const dismiss = h(
    'button',
    { type: 'button', className: 'radio__skip', 'aria-label': 'Skip transmission', onclick: clear },
    'Skip'
  );
  radio.node.append(dismiss);
  layer.append(radio.node);
  let remaining = 0;
  // During crew dialogue the latest request temporarily occupies the bearing
  // row. It has its own reading time and never pauses or cancels the voice.
  let receipt = false,
    optional = false,
    guidance = '',
    guidanceSeconds = 0;
  function clear() {
    if (!radio.node.hidden) audioManager.speech.stop();
    radio.node.hidden = panel.hidden = true;
    remaining = guidanceSeconds = 0;
  }
  /** One short line in the bearing row, without a card. The latest one wins. */
  function brief(text: string, yields = false) {
    receipt = true;
    optional = yields;
    guidance = text;
    guidanceSeconds = 2;
  }
  return {
    clear,
    guidance(local: boolean) {
      return guidanceSeconds > 0 && !(receipt && optional && local) ? guidance : '';
    },
    clearNote() {
      panel.hidden = true;
      guidanceSeconds = 0;
    },
    /** Points are only told once, so this line always shows. */
    receipt(text: string) {
      brief(text);
    },
    recorded(name: string) {
      // The Journal has it anyway, so it gives way to any other line.
      if (guidanceSeconds <= 0) brief('Journal · ' + name, true);
    },
    get onAir() {
      return !radio.node.hidden;
    },
    get quiet() {
      return !!panel.hidden && !!radio.node.hidden;
    },
    note(name: string, body: string, duration = 6, letter = false) {
      if (!radio.node.hidden) {
        receipt = false;
        guidance = name + ' · ' + body;
        guidanceSeconds = duration;
        return;
      }
      // A new discovery can replace the panel while a Journal receipt
      // is still using the bearing row.
      if (!receipt) guidanceSeconds = 0;
      panel.toggleAttribute('data-letter', letter);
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
      if (guidanceSeconds > 0) guidanceSeconds -= dt;
      if (remaining <= 0) return;
      remaining -= dt;
      if (remaining <= 0) {
        if (audioManager.speech.speaking) remaining = 0.25;
        else radio.node.hidden = panel.hidden = true;
      }
    },
  };
}
