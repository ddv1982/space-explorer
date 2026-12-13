import { getBackgroundMotion } from '@/config/motionSettings';
import { recordings } from '@/config/story/recordings';
import { live, script, radioSetting, voices, type Voice, type Line } from '@/config/story/chapters';
import { audioManager } from '@/systems/AudioManager';
import { h, mountUiLayer } from '@/ui/dom';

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
    h(
      'div',
      {},
      h('div', { className: 'radio__id' }, name, channel, h('i', { className: 'radio__wave', 'aria-hidden': 'true' })),
      text
    )
  );
  let previous: Voice | undefined;
  function show() {
    const full = radioSetting.get() === 'full';
    portrait.hidden = !full;
    if (full && previous) portrait.src = '/assets/radio/' + previous + '.svg';
    node.toggleAttribute('data-moving', full && getBackgroundMotion() === 'glide');
    node.hidden = false;
  }
  function speak(line: Line, offset?: number | null) {
    const [id, message] = script[line];
    if (offset !== null) audioManager.speech.play(line, offset);
    const speaker = voices[id];
    channel.textContent = id === 'elara' && live(line) ? 'Kestrel · open channel' : speaker.channel;
    if (id !== previous) {
      name.textContent = speaker.name;
      node.style.setProperty('--signal', speaker.colour);
      if (offset === undefined && radioSetting.get() === 'full') signature(id);
      previous = id;
      show();
    } else if (node.hidden) show();
    text.textContent = message;
  }
  return { node, speak, show };
}

// The lane keeps its dimensions while the receiver is hidden. Measure only
// when the viewport changes, so CSS owns every responsive breakpoint.
export function flightReceiver() {
  const radio = receiver();
  radio.node.classList.add('radio--flight');
  const layer = mountUiLayer();
  const lane = h('div', { className: 'radio-lane' }, radio.node);
  layer.append(lane);
  let lastWidth = 0,
    lastHeight = 0;
  const bounds = { right: 0, top: 0 };
  return {
    ...radio,
    bounds(width: number, height: number) {
      if (lastWidth !== width || lastHeight !== height) {
        lastWidth = width;
        lastHeight = height;
        bounds.right = ((lane.offsetLeft + lane.offsetWidth) * width) / (layer.clientWidth || width);
        bounds.top = (lane.offsetTop * height) / (layer.clientHeight || height);
      }
      return bounds;
    },
    destroy: () => layer.remove(),
  };
}

// Allow the last syllable and the visual beat after it to finish before each cut.
export function dialogue(lines: readonly Line[], seconds: number, say: (line: Line) => void) {
  const slots = lines.map((id) => recordings[id][1] / 1000 + 0.86);
  const total = slots.reduce((a, b) => a + b, 0);
  const rest = Math.max(0, seconds - total) / lines.length;
  let time = 0;
  const ends = slots.map((length) => (time += length + rest));
  let index = -1;
  void audioManager.speech.preload(lines[0]);
  return {
    seconds: time,
    update(elapsed: number) {
      while (index + 1 < lines.length && (index < 0 || elapsed >= ends[index])) {
        say(lines[++index]);
        if (lines[index + 1]) void audioManager.speech.preload(lines[index + 1]);
      }
      const start = ends[index - 1] ?? 0;
      return index + (elapsed - start) / (ends[index] - start);
    },
  };
}
