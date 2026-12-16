import { paintSpecies } from './wildlife';
import { trails } from '@/config/trails';
import { flags, original, discoveryCount } from '@/config/discoveries';
import { readAtlas, surveyTotal, roverPaint, finishes, paintUnlocked, choosePaint } from '@/config/atlas';
import { regions } from '@/config/regions';
import { getShipHull, getSelectedShipHull } from '@/config/shipHulls';
import { getLevelConfig } from '@/config/LevelsConfig';
import { campaignCleared, surveysFound } from '@/config/expedition';
import { exploredSectors } from '@/config/mastery';
import { surfaces, vehicles, minerals, type Mineral } from '@/config/surfaces';
import { prefersReducedMotion } from '@/utils/device';
import { getBackgroundMotion } from '@/config/motionSettings';
import { radioSetting } from '@/config/story/chapters';
import { audioManager } from '@/systems/AudioManager';
import { listSaveSlots } from '@/systems/SaveSlotStorage';
import { cargo } from '@/systems/exploration/survey';
import { h } from '@/ui/dom';
import { chartPlanet } from '@/ui/starChart';
import { receiver } from '../cinematics/radio';
import { key } from './key';

export function planetaryAtlas(
  layer: HTMLElement,
  focus: number,
  visit: (level: number, origin?: boolean, home?: boolean) => void,
  exit: () => void
) {
  const snapshot = readAtlas();
  const { book, all, total } = snapshot;
  const kit = cargo(book);
  const completed = campaignCleared.get() || campaignCleared.reload();
  const prior = listSaveSlots().reduce((level, s) => (s.occupied ? Math.max(level, s.level - 1) : level), 1);
  const visited = all.reduce((mask, found, i) => (found ? mask | (1 << i) : mask), 0);
  // Solenne opens after the ending, never from a saved approach to the last boss.
  const final = 1 << (surfaces.length - 1);
  const open = completed ? final * 2 - 1 : (visited | exploredSectors() | (2 ** prior - 1)) & (final - 1);
  const detail = h('div', { className: 'atlas__detail' });
  const radio = receiver();
  const strip = h('div', { className: 'atlas__strip', role: 'group', 'aria-label': 'Select a world' });
  const count = book.filter((mask) => mask & flags.relay).length;
  function select(index: number) {
    audioManager.speech.stop();
    radio.node.hidden = true;
    const world = surfaces[index],
      level = index + 1,
      mask = book[index];
    const available = !!(open & (1 << index));
    const name = getLevelConfig(level).planetName;
    Array.from(strip.children).forEach((el, i) => el.setAttribute('aria-pressed', String(i === index)));
    const photo = h('div', { className: 'atlas__photo' }, chartPlanet(level));
    if (available) photo.style.backgroundImage = 'url(/assets/surfaces/' + level + '.webp)';
    const journal = h('div', { className: 'atlas__log' });
    const go = key(available ? 'Land on ' + name : 'Locked', () => visit(level), 'ui-btn--primary');
    go.disabled = !available;
    const actions = h('div', { className: 'atlas__actions' }, go);
    if (mask & flags.relay && radioSetting.get() !== 'off')
      actions.append(key('Play log', () => radio.speak(world.line)));
    if (mask === original)
      actions.append(
        h(
          'a',
          { className: 'ui-btn', href: '/assets/surfaces/' + level + '.webp', download: name + '.webp' },
          'Postcard'
        )
      );
    if (all.every((m) => m & flags.circuit)) actions.append(key('The long way home', () => visit(14, true, true)));
    if (total === 70) actions.append(key('The first lamp', () => visit(14, true)));
    const entry = (title: string, body: string) => {
      const row = h('details', {}, h('summary', {}, title), h('p', {}, body));
      journal.append(row);
      return row;
    };
    world.names.forEach((name, i) => {
      const found = mask & (1 << i);
      entry(
        found ? name : 'Uncharted landmark ' + (i + 1),
        found ? world.log[i] : 'Scan this landmark to recover its log.'
      );
    });
    const visitedRegions = all[index];
    const plan = regions[world.event];
    if (visitedRegions & flags.station) entry(plan[3], 'Station restored. The local front has eased.');
    if (visitedRegions & flags.secret) entry(plan[4], plan[5]);
    const trail = trails[world.event];
    const ports = snapshot.ports[index];
    entry(
      'Landing log · ' + surveysFound(ports) + '/3',
      plan
        .slice(0, 3)
        .filter((_, i) => ports & (1 << i))
        .join('  ·  ') +
        (visitedRegions & flags.circuit ? ' · Circumnavigated' : ' · Travel either way around the planet.') +
        (visitedRegions & flags.homecoming ? ' You returned to your landing lights.' : '')
    );
    if (visitedRegions & flags.wonder) entry(trail.name, trail.memory);
    if (visitedRegions & flags.wildlife) {
      const animal = entry(trail.species, trail.behaviour);
      const specimen = h('canvas', { width: 320, height: 144, className: 'atlas__specimen', 'aria-hidden': 'true' });
      const ctx = specimen.getContext('2d');
      if (ctx) paintSpecies(ctx, world);
      animal.append(specimen);
    }
    const text = h(
      'div',
      { className: 'atlas__entry' },
      h('small', {}, String(level).padStart(2, '0') + '   /   ' + getLevelConfig(level).name),
      h('h2', {}, name),
      h(
        'p',
        {},
        world.title +
          ' · ' +
          (vehicles[world.vehicle].lift ? getShipHull(getSelectedShipHull()).name : world.vehicle) +
          ' / ' +
          vehicles[world.vehicle].perk
      ),
      actions,
      available
        ? journal
        : h(
            'p',
            {},
            level === 14
              ? 'Complete the campaign to visit Solenne.'
              : 'Complete sector ' + level + ' to chart this world.'
          ),
      available &&
        h(
          'p',
          { className: 'atlas__samples' },
          ...world.samples.map((s, j) => h('span', {}, (mask & (flags.sampleA << j) ? '✓ ' : '◇ ') + s))
        ),
      radio.node
    );
    detail.replaceChildren(photo, text);
  }
  surfaces.forEach((_, i) => {
    const name = getLevelConfig(i + 1).planetName;
    const button = key('', () => select(i), 'atlas__world');
    button.append(
      chartPlanet(i + 1),
      h('small', {}, open & (1 << i) ? surveysFound(all[i]) + '/' + discoveryCount : '—')
    );
    button.setAttribute('aria-label', name + (open & (1 << i) ? '' : ' locked'));
    button.toggleAttribute('data-locked', !(open & (1 << i)));
    strip.append(button);
  });
  const inventory = h(
    'details',
    { className: 'atlas__cargo' },
    h('summary', {}, 'Survey equipment  ·  ' + Object.values(kit).reduce((a, b) => a + b, 0) + '/28 samples')
  );
  for (const sample of Object.keys(kit) as Mineral[])
    inventory.append(h('p', {}, sample + ' × ' + kit[sample] + '  ·  ' + minerals[sample]));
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
  inventory.append(
    h(
      'p',
      {},
      'The long way home  ·  ' + all.filter((m) => m & flags.circuit).length + '/14 circuits for the final film.'
    )
  );
  inventory.append(h('p', {}, 'Rover paint · Chart all three landings on one world for Horizon gold.'), palette);
  inventory.append(
    h(
      'p',
      {},
      count === 14
        ? 'Aurora hull paint unlocked in Fleet hangar'
        : 'Recover all 14 recordings for Aurora hull paint. Complete the original 70 landmarks and samples for the first lighthouse film.'
    )
  );
  const panel = h(
    'section',
    { className: 'atlas', 'aria-label': 'Planetary Atlas' },
    h(
      'header',
      {},
      h(
        'div',
        {},
        h('small', {}, 'DISCOVERIES   /   ' + surveyTotal(all) + ' OF ' + all.length * discoveryCount),
        h('h1', {}, 'Planetary Atlas')
      ),
      key('Menu', exit)
    ),
    strip,
    detail,
    inventory
  );
  panel.toggleAttribute('data-moving', !prefersReducedMotion() && getBackgroundMotion() === 'glide');
  layer.append(panel);
  select(focus - 1);
  const escape = (event: KeyboardEvent) => {
    if (event.code === 'Escape') exit();
  };
  window.addEventListener('keydown', escape);
  return () => window.removeEventListener('keydown', escape);
}
