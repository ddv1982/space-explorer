import Phaser from 'phaser';
import { getBrowserStorage } from '@/storage/storedPreference';
import { h } from '@/ui/dom';
import { story } from '@/config/story/catalog';
import { radioSetting, type Line } from '@/config/story/chapters';
import { regions } from '@/config/regions';
import { site, original, type Site } from '@/config/discoveries';
import { memory, echoes, memoryBit, type Atlas } from '@/config/atlas';
import { speciesUrl } from './wildlife';
import { surfaces } from '@/config/surfaces';
import { trails } from '@/config/trails';
import { audioManager } from '@/systems/AudioManager';
import { key } from './key';
import { plateUrl } from './plates';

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

export function speciesPortrait(level: number) {
  const portrait = h('span', { className: 'folio__species', 'aria-hidden': 'true' });
  portrait.style.backgroundImage = 'url(' + speciesUrl(surfaces[level - 1]) + ')';
  return portrait;
}

export function memoryPage(level: number, atlas: Atlas, select: (id: Site) => void) {
  const index = level - 1,
    mask = atlas.all[index],
    seen = atlas.history[index],
    chapter = atlas.chapters[index];
  const world = surfaces[index],
    plan = trails[world.event];
  const view = photo(level);
  const album = h('div', { className: 'folio__album' });
  const prose = h(
    'div',
    { className: 'folio__story' },
    h('small', {}, chapter.recording ? 'CREW RECORDING' : 'PLANETARY MEMORY'),
    h('h2', {}, plan.spectacle)
  );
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
  if (chapter.recording) {
    line(world.line);
    line(world.reply);
  } else prose.append(h('p', {}, 'Take the main road or linger at your landing site to hear the crew.'));
  for (const id of echoes) if (seen & memoryBit(id)) line(id);
  if (seen & memory.safe && !(seen & memoryBit('farShelter'))) line('farShelter');
  if (seen & memory.missing && !(seen & memoryBit('farSilence'))) line('farSilence');
  function entry(id: Site, label: string, done: boolean, name: string) {
    prose.append(
      h(
        'button',
        { type: 'button', className: 'folio__moment', onclick: () => select(id) },
        id === site.wildlife && done && speciesPortrait(level),
        h('span', {}, h('small', {}, label), name),
        h('strong', { 'aria-label': done ? 'Remembered' : 'View clue' }, done ? '✓' : '›')
      )
    );
  }
  entry(site.wildlife, 'Wildlife', chapter.wildlife, plan.species);
  entry(site.wonder, 'Hidden wonder', chapter.wonder, plan.name);
  entry(site.station, 'Restoration', chapter.restored, world.front.name);
  entry(site.homecoming, 'Homecoming', chapter.home, chapter.home ? 'Returned to the ship' : 'Find your way home');
  for (let i = 0; i < 3; i++) {
    if (!((atlas.ports[index] | seen) & (1 << i))) continue;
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
  if (chapter.wonder) album.append(h('p', {}, plan.memory));
  if (atlas.book[index] === original)
    album.append(
      h('a', { className: 'ui-btn', href: plateUrl(level, 0), download: world.event + '.webp' }, 'Postcard')
    );
  return h('section', { className: 'folio__memories' }, album, prose);
}
