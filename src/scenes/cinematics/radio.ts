import { story } from '@/config/story/catalog';
import { getBackgroundMotion } from '@/config/motionSettings';
import { live, radioSetting, type Voice, type Line } from '@/config/story/chapters';
import { audioManager } from '@/systems/AudioManager';
import { captionMs } from '@/systems/narrative/dialogue';
import { h, mountUiLayer } from '@/ui/dom';

export function signature(id: Voice, level = 0.34) {
  const step = id === 'architect' ? 0.46 : id === 'veyra' ? 0.14 : 0.26;
  story.voices[id].notes.forEach((note, i) =>
    audioManager.playDiscoveryNote(
      note,
      level * (1 - 0.12 * i),
      step * i,
      id === 'veyra' || id === 'architect' ? 'triangle' : 'sine'
    )
  );
}

const preloadedPortraits = new Set<Voice>();

function portraitUrl(id: Voice) {
  return '/assets/radio/' + id + '.webp';
}

export function preloadPortrait(id: Voice) {
  if (radioSetting.get() !== 'full' || preloadedPortraits.has(id) || typeof Image === 'undefined') return;
  preloadedPortraits.add(id);
  const img = new Image();
  img.decoding = 'async';
  img.src = portraitUrl(id);
  void img.decode().catch(() => preloadedPortraits.delete(id));
}

/** Only cue the music when the speaker changes. The text always carries the complete message. */
export function receiver() {
  const portrait = h('img', { alt: '', decoding: 'async' });
  const frame = h('span', { className: 'radio__portrait', 'aria-hidden': 'true', hidden: true }, portrait);
  let previous: Voice | undefined;
  let broken: Voice | undefined;
  portrait.onerror = () => {
    broken = previous;
    frame.hidden = true;
  };
  const name = h('strong');
  const channel = h('span');
  const text = h('p');
  const node = h(
    'div',
    { className: 'radio', 'aria-live': 'polite', hidden: true },
    frame,
    h(
      'div',
      { className: 'radio__body' },
      h('div', { className: 'radio__id' }, name, channel, h('i', { className: 'radio__wave', 'aria-hidden': 'true' })),
      text
    )
  );
  function show() {
    const full = radioSetting.get() === 'full';
    if (full && previous) {
      const nextSrc = portraitUrl(previous);
      if (portrait.getAttribute('src') !== nextSrc) portrait.src = nextSrc;
      frame.hidden = broken === previous;
    } else {
      frame.hidden = true;
    }
    node.toggleAttribute('data-moving', full && getBackgroundMotion() === 'glide');
    node.hidden = false;
  }
  function speak(line: Line, startWindowMs?: number) {
    audioManager.speech.play(line, startWindowMs);
    const [id, message] = story.script[line];
    display(id, message, line);
  }
  function display(id: Voice, message: string, line?: Line) {
    const speaker = story.voices[id];
    channel.textContent =
      line === 'firstEcho'
        ? 'Kestrel · original computer'
        : id === 'elara' && line && live(line)
          ? 'Kestrel · open channel'
          : speaker.channel;
    name.textContent = line === 'firstEcho' ? 'ECHO  /  Kestrel' : speaker.name;
    if (id !== previous) {
      node.style.setProperty('--signal', speaker.colour);
      if (radioSetting.get() === 'full') signature(id);
      if (broken === id) broken = undefined;
      previous = id;
      show();
    } else if (node.hidden) show();
    text.textContent = message;
  }
  return { node, speak, show, tip: (message: string) => display('echo', message) };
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
  const slots = lines.map((id) => captionMs(id) / 1000);
  const total = slots.reduce((a, b) => a + b, 0);
  const rest = Math.max(0, seconds - total) / lines.length;
  let index = 0,
    elapsed = 0,
    within = 0;
  let length = slots[0] + rest;
  const duration = Math.max(total, seconds);
  let started = false;
  function startLine() {
    say(lines[index]);
    const next = lines[index + 1];
    if (next) {
      void audioManager.speech.preload(next);
      preloadPortrait(story.script[next][0]);
    }
  }
  void audioManager.speech.preload(lines[0]);
  preloadPortrait(story.script[lines[0]][0]);
  return {
    get progress() {
      return Math.min(1, elapsed / duration);
    },
    update(dt: number) {
      if (!started) {
        startLine();
        started = true;
      }
      // Leave room for the fade even if a recording arrived after its caption.
      if (within >= length - 1.5 && audioManager.speech.speaking) return index + within / length;
      elapsed += dt;
      within += dt;
      if (within >= length && index + 1 < lines.length) {
        within -= length;
        length = slots[++index] + rest;
        startLine();
      }
      return index + within / length;
    },
  };
}
