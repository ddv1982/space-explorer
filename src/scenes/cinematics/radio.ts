import { getBackgroundMotion } from '@/config/motionSettings';
import { radioSetting, voices, type Voice, type Line } from '@/config/story/chapters';
import { audioManager } from '@/systems/AudioManager';
import { h } from '@/ui/dom';

export function signature(id: Voice, level = 0.34) {
  const step = id === 'architect' ? 0.46 : id === 'veyra' ? 0.14 : 0.26;
  voices[id].notes.forEach((note, i) =>
    audioManager.playDiscoveryNote(
      note,
      level * (1 - 0.12 * i),
      step * i,
      id === 'veyra' || id === 'architect' ? 'triangle' : 'sine'
    )
  );
}

/** Only cue the music when the speaker changes. The text always carries the complete message. */
export function receiver() {
  const portrait = h('img', { alt: '' });
  portrait.onerror = () => {
    portrait.hidden = true;
  };
  const name = h('strong');
  const channel = h('span');
  const text = h('p');
  const node = h(
    'div',
    { className: 'radio', 'aria-live': 'polite', hidden: true },
    portrait,
    h('div', {}, h('div', { className: 'radio__id' }, name, channel, h('i', { 'aria-hidden': 'true' })), text)
  );
  let previous: Voice | undefined;
  function show() {
    const full = radioSetting.get() === 'full';
    portrait.hidden = !full;
    if (full && previous) portrait.src = '/assets/radio/' + previous + '.svg';
    node.toggleAttribute('data-moving', full && getBackgroundMotion() === 'glide');
    node.hidden = false;
  }
  function speak([id, message]: Line) {
    if (id !== previous) {
      const speaker = voices[id];
      name.textContent = speaker.name;
      channel.textContent = speaker.channel;
      node.style.setProperty('--signal', speaker.colour);
      if (radioSetting.get() === 'full') signature(id);
      previous = id;
      show();
    } else if (node.hidden) show();
    text.textContent = message;
  }
  return { node, speak, show };
}

export function dialogue(lines: readonly Line[], say: (line: Line) => void) {
  let index = -1;
  return (t: number) => {
    const next = Math.min(lines.length - 1, Math.floor(t * lines.length));
    if (index === next) return;
    index = next;
    say(lines[next]);
  };
}
