import { choice, choiceRow, navigate } from '@/ui/navigation';
import { hints, temperaments } from '@/config/fieldGuide';
import { plateUrl } from './plates';
import { openJournal } from './journal';
import type { AtlasFeature } from './atlasFilm';
import { known } from '@/systems/exploration/visitor';
import { trails } from '@/config/trails';
import { flags, original, discoveryCount, journalGoals, site } from '@/config/discoveries';
import {
  readAtlas,
  surveyTotal,
  roverPaint,
  finishes,
  paintUnlocked,
  choosePaint,
  visitors,
  bonds,
  type Atlas,
} from '@/config/atlas';
import { regions } from '@/config/regions';
import { getShipHull, type ShipHullId } from '@/config/shipHulls';
import { getLevelConfig } from '@/config/LevelsConfig';
import { recordedSights } from '@/systems/exploration/sights';
import { campaignCleared, surveysFound } from '@/config/expedition';
import { exploredSectors } from '@/config/mastery';
import { surfaces, vehicles, minerals, type Mineral } from '@/config/surfaces';
import { listSaveSlots } from '@/systems/SaveSlotStorage';
import { cargo } from '@/systems/exploration/survey';
import { h } from '@/ui/dom';
import { chartPlanet } from '@/ui/starChart';
import { speciesPortrait } from './memories';
import { key } from './key';

function records(snapshot: Atlas, local: HTMLElement) {
  const { all, total, completed, aurora, oriole } = snapshot;
  const kit = cargo(snapshot.book);
  const palette = h('div', { className: 'atlas__actions', role: 'group', 'aria-label': 'Rover paint' });
  function repaint() {
    const paint = roverPaint(snapshot);
    Array.from(palette.children).forEach((el, i) => el.setAttribute('aria-pressed', String(finishes[i] === paint)));
  }
  finishes.forEach((paint, i) => {
    const button = key(paint.name + (total < paint.required ? ' · ' + paint.required : ''), () => {
      choosePaint(i, snapshot);
      repaint();
    });
    button.disabled = !paintUnlocked(i, snapshot);
    palette.append(button);
  });
  repaint();
  choiceRow(palette);
  const worlds = all.length;
  return h(
    'details',
    { className: 'atlas__cargo' },
    h('summary', { className: 'ui-btn' }, 'Expedition records'),
    local,
    h(
      'p',
      {},
      completed +
        ' worlds remembered · ' +
        surveyTotal(all) +
        '/' +
        worlds * discoveryCount +
        ' field records · ' +
        total +
        '/' +
        site.station * worlds +
        ' histories and samples'
    ),
    h('p', {}, all.filter((m) => m & flags.circuit).length + '/' + worlds + hints.films),
    h('p', {}, snapshot.letters.filter(Boolean).length + '/' + worlds + hints.letters),
    h('p', {}, aurora ? 'Aurora hull paint unlocked.' : hints.aurora, ' ', oriole ? 'Oriole unlocked.' : hints.unlock),
    h('h3', {}, 'Rover paint'),
    palette,
    h('p', {}, hints.paint),
    h('h3', {}, 'Survey equipment'),
    ...Object.entries(kit).map(([sample, n]) => h('p', {}, sample + ' × ' + n + ' · ' + minerals[sample as Mineral]))
  );
}

export function planetaryAtlas(
  layer: HTMLElement,
  focus: number,
  ship: ShipHullId,
  visit: (level: number, feature?: AtlasFeature | 'visitor') => void,
  exit: () => void
) {
  const snapshot = readAtlas();
  const hull = getShipHull(ship);
  const { book, all, chapters } = snapshot;
  const cleared = campaignCleared.get() || campaignCleared.reload();
  const prior = listSaveSlots().reduce((level, s) => (s.occupied ? Math.max(level, s.level - 1) : level), 1);
  const visited = chapters.reduce((mask, c, i) => (c.visited ? mask | (1 << i) : mask), 0);
  // Solenne opens after the ending, never from a saved approach to the last boss.
  const final = 1 << (surfaces.length - 1);
  const open = cleared ? final * 2 - 1 : (visited | exploredSectors() | (2 ** prior - 1)) & (final - 1);
  const detail = h('div', { className: 'atlas__detail' });
  const strip = h('div', { className: 'atlas__strip', role: 'group', 'aria-label': 'Select a world' });
  const local = h('p');
  const log = records(snapshot, local);
  let selected = -1;
  let closeJournal: (() => void) | undefined;
  function showRecords() {
    if (!log.open) return;
    const level = selected + 1;
    local.textContent =
      getLevelConfig(level).planetName +
      ' · ' +
      chapters[selected].count +
      '/5 experiences · ' +
      surveysFound(all[selected]) +
      '/' +
      discoveryCount +
      ' field records · ' +
      surveysFound(recordedSights(level)) +
      '/3 optional sights · ' +
      (snapshot.letters[selected] ? 'Night Letter found' : 'Night Letter unseen');
  }
  log.ontoggle = showRecords;
  function select(index: number) {
    if (selected === index) return;
    selected = index;
    showRecords();
    const world = surfaces[index],
      level = index + 1,
      chapter = chapters[index];
    const available = !!(open & (1 << index));
    const name = getLevelConfig(level).planetName;
    Array.from(strip.children).forEach((el, i) => choice(el as HTMLElement, i === index));
    const photo = h(
      'div',
      { className: 'atlas__photo' },
      available ? h('img', { src: plateUrl(level, 0), alt: '', decoding: 'async' }) : chartPlanet(level)
    );
    const plan = trails[world.event];
    const intro = h(
      'div',
      { className: 'atlas__intro' },
      h('small', {}, available ? world.title : 'Uncharted'),
      h('h2', {}, name),
      h(
        'p',
        {},
        available
          ? chapter.complete
            ? plan.fragment
            : world.history
          : level === surfaces.length
            ? hints.finish
            : 'Complete sector ' + level + ' to chart this world.'
      )
    );
    photo.append(intro);
    if (!available) {
      detail.replaceChildren(photo);
      return;
    }
    const replay = () => visit(level, 'replay');
    const journal = (recording = false) => {
      closeJournal = openJournal(layer, {
        level,
        atlas: snapshot,
        replay,
        recording,
        close: () => {
          closeJournal = undefined;
        },
      });
    };
    const actions = h(
      'div',
      { className: 'atlas__actions' },
      key('Land on ' + name, () => visit(level), 'ui-btn--primary'),
      !!(visitors.read()[index] & known.descent) && key('Replay creature', () => visit(level, 'visitor')),
      key('Journal', () => journal()),
      chapter.recording && key('Crew recording', () => journal(true))
    );
    const route = h(
      'div',
      { className: 'atlas__route' },
      h(
        'small',
        {},
        bonds.read()[index] ? temperaments[world.event][0] + ' remembers you · ' : 'Landings available · ',
        vehicles[world.vehicle].lift ? hull.name : world.vehicle
      ),
      h(
        'p',
        {},
        regions[world.event]
          .slice(0, 3)
          .filter((_, i) => snapshot.ports[index] & (1 << i))
          .join(' · ')
      )
    );
    const wildlife =
      chapter.wildlife && h('div', { className: 'atlas__species' }, speciesPortrait(level), plan.species);
    detail.replaceChildren(photo, h('div', { className: 'atlas__entry' }, route, wildlife, actions));
  }
  surfaces.forEach((_, i) => {
    const name = getLevelConfig(i + 1).planetName;
    const button = h(
      'button',
      {
        type: 'button',
        className: 'ui-btn atlas__world',
        onclick: () => select(i),
        title: name,
        'aria-label': name + (open & (1 << i) ? '' : ' locked'),
      },
      chartPlanet(i + 1)
    );
    button.toggleAttribute('data-locked', !(open & (1 << i)));
    if (open & (1 << i) && chapters[i].visited) {
      button.dataset.visited = chapters[i].complete ? 'remembered' : 'visited';
      button.setAttribute('aria-description', button.dataset.visited);
    }
    strip.append(button);
  });
  const films = h('div', { className: 'atlas__actions' });
  const show = (name: string, feature: AtlasFeature) => films.append(key(name, () => visit(surfaces.length, feature)));
  if (all.every((m) => m & flags.circuit)) show('The long way home', 'home');
  if (book.every((m) => m === original)) show('The first lamp', 'origin');
  if (snapshot.completed >= journalGoals.lastFragment) show('The missing day', 'echo');
  const panel = h(
    'section',
    { className: 'atlas', 'aria-label': 'Planetary Atlas' },
    h('header', {}, h('h1', {}, 'Planetary Atlas'), key('Menu', exit)),
    strip,
    detail,
    films.childElementCount > 0 && h('details', {}, h('summary', { className: 'ui-btn' }, 'Expedition films'), films),
    log
  );
  layer.append(panel);
  select(focus - 1);
  navigate(panel, strip);
  (strip.children[selected] as HTMLElement).focus({ preventScroll: true });
  const escape = (event: KeyboardEvent) => {
    if (event.code === 'Escape' && !layer.querySelector('dialog[open]')) exit();
  };
  window.addEventListener('keydown', escape);
  return () => {
    closeJournal?.();
    window.removeEventListener('keydown', escape);
  };
}
