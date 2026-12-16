import Phaser from 'phaser';
import { getBrowserStorage } from '@/storage/storedPreference';
import { h } from '@/ui/dom';
import { story } from '@/config/story/catalog';
import { radioSetting, type Line } from '@/config/story/chapters';
import { regions } from '@/config/regions';
import { flags } from '@/config/discoveries';
import { surfaces } from '@/config/surfaces';
import { trails } from '@/config/trails';
import { audioManager } from '@/systems/AudioManager';
import { key } from './key';
import { plateUrl } from './plates';
import { memories } from './encounter';

const photoKey = (level: number) => 'space-explorer.view.v1.' + level;

// Only a deliberate Remember view captures pixels. Bound each postcard
// independently so even a full album leaves space for campaign checkpoints.
export function rememberView(scene: Phaser.Scene, level: number) {
  scene.game.events.once(Phaser.Core.Events.POST_RENDER, () => {
    const source = scene.game.canvas;
    const scale = Math.min(1, 512 / Math.max(source.width, source.height));
    const card = h('canvas', { width: Math.round(source.width * scale), height: Math.round(source.height * scale) });
    try {
      const ctx = card.getContext('2d');
      if (!ctx) return;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(source, 0, 0, card.width, card.height);
      let url = card.toDataURL('image/jpeg', 0.82);
      if (url.length > 48000) url = card.toDataURL('image/jpeg', 0.58);
      if (url.length <= 48000) getBrowserStorage()?.setItem(photoKey(level), url);
    } catch {
      /* The recorded sight still has its original landscape. */
    }
  });
}

function photo(level: number) {
  try {
    const url = getBrowserStorage()?.getItem(photoKey(level));
    if (url?.startsWith('data:image/jpeg;base64,')) return url;
  } catch {
    /* Browser storage is optional. */
  }
}

export function memoryPage(level: number, mask: number, ports: number) {
  const world = surfaces[level - 1],
    plan = trails[world.event];
  const seen = memories.read()[level - 1];
  const view = photo(level);
  const album = h('div', { className: 'folio__album' });
  const prose = h('div', { className: 'folio__story' }, h('small', {}, 'CREW RECORDING'), h('h2', {}, plan.spectacle));
  function line(id: Line) {
    const [speaker, text] = story.script[id];
    const name = story.voices[speaker].name;
    prose.append(
      h(
        'p',
        {},
        radioSetting.get() === 'full' ? key('▶ ' + name, () => audioManager.speech.play(id)) : h('strong', {}, name),
        text
      )
    );
  }
  if (seen || mask & flags.relay) {
    line(world.line);
    line(world.reply);
  } else prose.append(h('p', {}, 'Take the main road or linger at your landing site to hear the crew.'));
  if (mask & flags.wonder) prose.append(h('p', {}, plan.memory));
  for (let i = 0; i < 3; i++) {
    if (!((ports | seen) & (1 << i))) continue;
    const name = regions[world.event][i];
    const shot = i === 0 && view;
    album.append(
      h(
        'figure',
        {},
        h('img', { src: shot || plateUrl(level, i), alt: name, decoding: 'async', loading: 'lazy' }),
        h('figcaption', {}, h('strong', {}, name), mask & (1 << i) ? world.log[i] : shot ? 'Your photograph' : '')
      )
    );
  }
  return h('section', { className: 'folio__memories' }, album, prose);
}
