import { getSelectedShipHull, type ShipHullId } from '@/config/shipHulls';
import { h } from '@/ui/dom';
import { key } from './key';
import { getLevelConfig } from '@/config/LevelsConfig';
import { type Atlas } from '@/config/atlas';
import { surfaces } from '@/config/surfaces';
import { trails } from '@/config/trails';

import { allDiscoveries, discoveryCount, site, type Site } from '@/config/discoveries';
import { surveysFound } from '@/config/expedition';
import { entryText, title, groups, milestones, prerequisite, destination } from '@/systems/exploration/journal';
import { pin, pinned, explored, immersive, type SurveyTools } from '@/systems/exploration/surveyTools';
import { route, longitude, circumference, westEdge, offsetTo } from '@/systems/exploration/survey';
import type { FieldTripState } from '@/systems/exploration/fieldTrip';
import { audioManager } from '@/systems/AudioManager';
import { radioSetting } from '@/config/story/chapters';
import { story } from '@/config/story/catalog';
import { landmarkFrame } from './landmarks';
import { paintSpecies } from './wildlife';
import { routeMap } from './routeMap';
import './journal.css';

interface BookOptions {
  level: number;
  atlas: Atlas;
  close?: () => void;
  visit?: { hull: ShipHullId; tools: SurveyTools; trip: FieldTripState; mask: number; storm: number };
  replay?: () => void;
}
const entries = groups.flatMap((g) => [...g.items]);
function illustration(level: number, id: Site, known: boolean, hull: ShipHullId) {
  const world = surfaces[level - 1];
  const art = h('div', { className: 'folio__art', 'aria-hidden': 'true' });
  if (id === site.wildlife) {
    const canvas = h('canvas', { width: 320, height: 144 });
    const ctx = canvas.getContext('2d');
    if (ctx) paintSpecies(ctx, world);
    art.append(canvas);
  } else if (id === site.homecoming || id === site.circuit) {
    art.style.backgroundImage =
      id === site.homecoming
        ? 'url(/assets/shipyard/hangar-' + hull + '.webp)'
        : 'url(/assets/planets/planet-' + String(level).padStart(2, '0') + '.webp)';
  } else {
    const frame = id === site.wonder ? 2 : landmarkFrame(world, id);
    art.style.backgroundImage = 'url(/assets/surfaces/' + (frame < 6 ? 'relics' : 'monuments') + '.webp)';
    art.style.backgroundSize = '300% 200%';
    art.style.backgroundPosition = (frame % 3) * 50 + '% ' + Math.floor((frame % 6) / 3) * 100 + '%';
  }
  art.toggleAttribute('data-unknown', !known);
  return art;
}

export function openJournal(layer: HTMLElement, { level, atlas, visit, close, replay }: BookOptions) {
  const world = surfaces[level - 1],
    plan = trails[world.event],
    mask = atlas.all[level - 1];
  const name = getLevelConfig(level).planetName;
  const j = visit?.tools.journey;
  const points = route(level);
  const map = h('canvas', { 'aria-label': 'Route around ' + name });
  const details = h('section', { className: 'folio__detail', 'aria-live': 'polite' });
  const list = h('div', { className: 'folio__list' });
  const tabs = h('div', { className: 'folio__tabs', 'aria-label': 'Discovery categories', role: 'group' });
  const notes = h('div', { className: 'folio__notes' });
  const view = h('div', { className: 'folio__body' }, list, details);
  const panorama = h('div', { className: 'folio__map' }, map);
  panorama.style.backgroundImage = 'url(/assets/surfaces/' + level + '.webp)';
  const nav = h('p', { className: 'folio__legend' });
  const dialog = h('dialog', { className: 'folio', 'aria-label': 'Explorer’s Journal' });
  let playAfterClose = false;
  const hull = visit?.hull ?? getSelectedShipHull();
  const dismiss = () => dialog.close();
  const routeStart = j?.rover.landing ?? 0;
  const visited = visit?.tools.mapped ?? explored(level);
  const locate = (entry: Site) => {
    const id = prerequisite(entry, visit?.mask ?? mask);
    return visit
      ? destination(id, visit.tools.journey, points, visit.trip)
      : (points[id] ?? (id === site.wonder ? plan.forks[0] : id === site.wildlife ? plan.habitat : routeStart));
  };
  const count = surveysFound(mask);
  const drawMap = () =>
    routeMap(map, {
      world,
      mask,
      visited,
      ports: atlas.ports[level - 1],
      points,
      focus: locate(current),
      land: routeStart,
      position: j?.rover.x,
      storm: visit?.storm,
      full: atlas.completed >= 10,
      forks: plan.forks,
    });
  const observer = new ResizeObserver(drawMap);
  const subtitle = h('small', {}, 'EXPLORER’S JOURNAL   /   ' + String(level).padStart(2, '0'));
  const header = h(
    'header',
    {},
    h('div', {}, subtitle, h('h1', {}, name)),
    h('strong', {}, count + ' / ' + discoveryCount),
    key('Close', dismiss)
  );
  const footer = h('footer', {}, h('span', {}, 'Hold Scan or E to sweep the landscape.'));
  if (visit) {
    const style = key('', () => {
      immersive.set(!immersive.get());
      mode();
    });
    function mode() {
      style.textContent = immersive.get() ? 'Immersive' : 'Exploration';
      style.setAttribute('aria-pressed', String(immersive.get()));
      style.title = 'Toggle immersive controls';
    }
    mode();
    footer.append(style);
  }
  if (mask === allDiscoveries && replay)
    footer.append(
      key('Replay finale', () => {
        playAfterClose = true;
        dismiss();
      })
    );
  dialog.append(header, panorama, nav, tabs, view, notes, footer);
  let current: Site = pinned(level) ?? entries.find((id) => !(mask & (1 << id))) ?? site.first;
  function select(id: Site) {
    current = id;
    const known = !!(mask & (1 << id)),
      tracked = pinned(level) === id;
    const category = groups.findIndex((group) => group.items.some((n) => n === id));
    Array.from(tabs.children).forEach((tab, i) => tab.setAttribute('aria-pressed', String(category === i)));
    notes.hidden = true;
    view.hidden = false;
    const at = locate(id);
    if (dialog.open) drawMap();
    const d = offsetTo(j?.rover.x ?? routeStart, at);
    const circuit = j
      ? Math.round(j.circuitProgress * 100) + '% of this lap'
      : 'Landing sites ' + surveysFound(atlas.ports[level - 1]) + '/3';
    nav.textContent =
      (j ? '▼ Target   ▲ You' : '▼ Target') +
      '   ·   ' +
      (id === site.circuit && !j?.restarting
        ? 'Either direction'
        : Math.abs(d) < 10
          ? 'At target'
          : (d < 0 ? 'West' : 'East') + ' ' + Math.round(Math.abs(d) / 10) + ' m') +
      '   ·   ' +
      circuit;
    const rows = groups[category].items;
    list.replaceChildren(
      ...rows.map((n, index) => {
        const done = !!(mask & (1 << n));
        const row = h(
          'button',
          {
            type: 'button',
            'aria-pressed': String(id === n),
            onclick: () => {
              select(n);
              (list.children[index] as HTMLElement).focus({ preventScroll: true });
            },
          },
          h('span', {}, done ? '✓' : '·'),
          title(world, n),
          n === pinned(level) && h('small', {}, 'PIN')
        );
        row.setAttribute('aria-label', title(world, n) + (done ? ', discovered' : ', missing'));
        return row;
      })
    );
    const text = entryText(world, id, visit?.mask ?? mask);
    const action = key(
      tracked ? 'Clear bearing' : 'Set bearing',
      () => {
        pin(level, tracked ? undefined : id);
        dismiss();
      },
      'ui-btn--primary'
    );
    let status = known ? 'RECOVERED' : 'FIELD CLUE';
    if (visit && known && !(visit.mask & (1 << id))) status += ' · Available this run';
    const hint =
      id === site.station && visit && visit.trip.progress < 1
        ? visit.trip.clue
        : id === site.circuit && j?.restarting
          ? 'Cross your landing to restart the circuit.'
          : text;
    details.replaceChildren(
      illustration(level, id, known, hull),
      h(
        'div',
        { className: 'folio__copy' },
        h('small', {}, status),
        h('h2', {}, title(world, id)),
        h('p', {}, hint),
        action
      )
    );
  }
  function archive() {
    notes.hidden = false;
    view.hidden = true;
    Array.from(tabs.children).forEach((tab, i) => tab.setAttribute('aria-pressed', String(i === groups.length)));
    const total = atlas.completed;
    const rewards = h('div', {}, h('h2', {}, 'Survey rewards'));
    for (const [needed, reward] of milestones)
      rewards.append(h('p', {}, (total >= needed ? '✓ ' : needed + ' worlds · ') + reward));
    const records = h('div', {}, h('h2', {}, 'Kestrel · ' + total + '/14 fragments'));
    for (const [i, bits] of atlas.all.entries())
      if (bits === allDiscoveries)
        records.append(
          h('p', {}, h('strong', {}, String(i + 1).padStart(2, '0') + '  '), trails[surfaces[i].event].fragment)
        );
    if (!total) records.append(h('p', {}, 'Complete a planet to recover a fragment of Kestrel’s transmission.'));
    if (total >= 5) {
      const line = h('p', {}, story.script.trailArchive[1]);
      records.prepend(
        key('Lost recording', () => {
          line.hidden = false;
          if (radioSetting.get() === 'full') audioManager.speech.play('trailArchive');
        }),
        line
      );
      line.hidden = true;
    }
    if (total >= 13)
      records.append(
        h(
          'p',
          {},
          'Solenne · 260 m east of the first lighthouse. Complete all 154 entries to launch The missing day from the Atlas.'
        )
      );
    notes.replaceChildren(rewards, records);
  }
  for (const group of groups) {
    const n = group.items.filter((i) => mask & (1 << i)).length;
    const tab = key(group.name + '  ' + n + '/' + group.items.length, () =>
      select(group.items.find((i) => !(mask & (1 << i))) ?? group.items[0])
    );
    tabs.append(tab);
  }
  tabs.append(key('Transmission', archive));
  map.onclick = (e) => {
    const box = map.getBoundingClientRect();
    const x = longitude(westEdge + ((e.clientX - box.left) / box.width) * circumference);
    select(
      entries.reduce(
        (best, n) => (Math.abs(offsetTo(x, locate(n))) < Math.abs(offsetTo(x, locate(best))) ? n : best),
        current
      )
    );
  };
  dialog.onclose = () => {
    observer.disconnect();
    audioManager.speech.stop();
    dialog.remove();
    close?.();
    if (playAfterClose) replay?.();
  };
  dialog.onkeydown = (e) => {
    if (e.code === 'KeyJ' && !e.repeat) dismiss();
  };
  layer.append(dialog);
  select(current);
  dialog.showModal();
  observer.observe(map);
}
