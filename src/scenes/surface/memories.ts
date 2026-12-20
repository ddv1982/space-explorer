import { getLevelConfig } from '@/config/LevelsConfig';
import { starChart } from './starChart';
import { letterPair } from '@/systems/exploration/nightSky';
import { surveysFound } from '@/config/expedition';
import { sights } from '@/config/sights';
import { hints } from '@/config/fieldGuide';
import Phaser from 'phaser';
import { getBrowserStorage } from '@/storage/storedPreference';
import { h } from '@/ui/dom';
import { story } from '@/config/story/catalog';
import { radioSetting, type Line } from '@/config/story/chapters';
import { regions, type Region } from '@/config/regions';
import { site, original, type Site } from '@/config/discoveries';
import { memory, echoes, memoryBit, type Atlas } from '@/config/atlas';
import { speciesUrl } from './wildlife';
import { surfaces, veins } from '@/config/surfaces';
import { trails } from '@/config/trails';
import { audioManager } from '@/systems/AudioManager';
import { key } from './key';
import type { ShipHullId } from '@/config/shipHulls';
import { regionAt } from '@/systems/exploration/survey';
import { grotto, plateUrl } from './plates';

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

export function photo(level: number) {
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

export function illustration(level: number, id: Site, known: boolean, hull: ShipHullId, at: number) {
  const world = surfaces[level - 1];
  const art = h('div', { className: 'folio__art', 'aria-hidden': 'true' });
  if (id === site.wildlife) {
    art.append(speciesPortrait(level));
  } else if (id === site.homecoming || id === site.circuit) {
    art.style.backgroundImage =
      id === site.homecoming
        ? 'url(/assets/shipyard/hangar-' + hull + '.webp)'
        : 'url(/assets/planets/planet-' + String(level).padStart(2, '0') + '.webp)';
  } else if (id === site.sampleA || id === site.sampleB) {
    const [colour, length, spacing] = veins[world.samples[id - site.sampleA]];
    art.style.color = '#' + colour.toString(16);
    for (let i = -1; i <= 1; i++) {
      const facet = h('span', { className: 'folio__mineral' });
      facet.style.transform = 'rotate(' + i * (16 + spacing * 3) + 'deg) scaleY(' + (i ? length / 120 : 1) + ')';
      art.append(facet);
    }
  } else if (id !== trails[world.event].landmark) {
    art.classList.add('folio__scene');
    art.style.backgroundImage =
      'url(' + (id === site.wonder && world.event === 'shoal' ? grotto : plateUrl(level, regionAt(at))) + ')';
  } else {
    const frame = trails[world.event].relics[id];
    art.style.backgroundImage = 'url(/assets/surfaces/' + (frame < 6 ? 'relics' : 'monuments') + '.webp)';
    art.style.backgroundSize = '300% 200%';
    art.style.backgroundPosition = (frame % 3) * 50 + '% ' + Math.floor((frame % 6) / 3) * 100 + '%';
  }
  art.toggleAttribute('data-unknown', !known);
  return art;
}

export function memoryPage(
  level: number,
  atlas: Atlas,
  sightings: number,
  select: (id: Site) => void,
  showSight: (i: Region) => void
) {
  const index = level - 1,
    mask = atlas.all[index],
    seen = atlas.history[index],
    chapter = atlas.chapters[index];
  const world = surfaces[index],
    plan = trails[world.event];
  const album = h('div', { className: 'folio__album' });
  const prose = h(
    'div',
    { className: 'folio__story' },
    h('small', {}, chapter.recording ? hints.recording : hints.planet),
    h('h2', {}, chapter.wonder ? plan.spectacle : world.title),
    h(
      'small',
      {},
      chapter.count + hints.experiences + surveysFound(mask) + hints.records + surveysFound(sightings) + '/3 sights'
    )
  );
  const { name, first, last, local } = letterPair(level);
  const count = atlas.letters.filter(Boolean).length;
  const found = !!(atlas.letters[first[0] - 1] || atlas.letters[last[0] - 1]);
  const letter = h(
    'div',
    { className: 'folio__letter' },
    h('small', {}, 'Night Letters · ' + count + '/' + atlas.letters.length),
    found && h('h2', {}, name)
  );
  if (!found) letter.append(h('p', {}, hints.readSky));
  else {
    for (const [where, text] of [first, last]) {
      const planet = getLevelConfig(where).planetName;
      letter.append(h('p', {}, h('strong', {}, planet + ' · '), atlas.letters[where - 1] ? text : hints.readSky));
    }
  }
  if (atlas.letters[index]) {
    const [, , , i] = local;
    letter.append(
      key(
        (sightings & (1 << i) ? '✓ ' : '') + 'View sight · ' + sights[world.event][i][2] + ' ›',
        () => showSight(i),
        'folio__related'
      )
    );
  }
  if (count === atlas.letters.length) letter.append(h('p', {}, hints.starlight));
  if (!found) prose.append(letter);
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
  } else prose.append(h('p', {}, hints.memory));
  for (const id of echoes) if (seen & memoryBit(id)) line(id);
  if (world.event === 'beacon' && seen & memory.safe)
    prose.append(
      h('img', {
        src: '/assets/surfaces/shelter.svg',
        alt: 'The schoolchildren drew your ship over the shelter at Bastion Fall.',
        className: 'folio__sketch',
      })
    );
  if (seen & memory.safe && !(seen & memoryBit('farShelter'))) line('farShelter');
  if (seen & memory.missing && !(seen & memoryBit('farSilence'))) line('farSilence');
  function entry(id: Site, label: string, done: boolean, name: string) {
    prose.append(
      h(
        'button',
        { type: 'button', className: 'ui-btn folio__moment', onclick: () => select(id) },
        id === site.wildlife && done && speciesPortrait(level),
        h('span', {}, h('small', {}, label), name),
        h('strong', { 'aria-label': done ? 'Remembered' : 'View clue' }, done ? '✓' : '›')
      )
    );
  }
  entry(site.wildlife, 'Wildlife', chapter.wildlife, plan.species);
  entry(site.wonder, 'Hidden wonder', chapter.wonder, plan.name);
  entry(site.station, 'Restoration', chapter.restored, world.front.name);
  entry(site.homecoming, 'Homecoming', chapter.home, chapter.home ? hints.foundHome : hints.findHome);
  for (let i = 0; i < 3; i++) {
    if (!((atlas.ports[index] | seen) & (1 << i))) continue;
    const name = regions[world.event][i];
    album.append(
      h(
        'figure',
        {},
        h('img', { src: plateUrl(level, i), alt: name, decoding: 'async', loading: 'lazy' }),
        h('figcaption', {}, h('strong', {}, name), mask & (1 << i) ? world.log[i] : '')
      )
    );
  }
  if (chapter.wonder) album.append(h('p', {}, plan.memory));
  if (atlas.book[index] === original)
    album.append(
      h('a', { className: 'ui-btn', href: plateUrl(level, 0), download: world.event + '.webp' }, 'Postcard')
    );
  return h(
    'section',
    { className: 'folio__memories' },
    found ? h('div', { className: 'folio__pair' }, starChart(first, last, atlas.letters), letter) : null,
    album,
    prose
  );
}
