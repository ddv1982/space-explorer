import { getSelectedShipHull, type ShipHullId } from '@/config/shipHulls';
import { h } from '@/ui/dom';
import { key } from './key';
import { getLevelConfig } from '@/config/LevelsConfig';
import { type Atlas } from '@/config/atlas';
import { surfaces } from '@/config/surfaces';
import { trails } from '@/config/trails';

import { allDiscoveries, discoveryCount, flags, journalGoals, site, type Site } from '@/config/discoveries';
import { surveysFound } from '@/config/expedition';
import { clue, title, groups, milestones, markerAt, navigate } from '@/systems/exploration/journal';
import { pin, pinned, explored, type SurveyTools } from '@/systems/exploration/surveyTools';
import { sights } from '@/config/sights';
import { regions, type Region } from '@/config/regions';
import { hours } from '@/systems/exploration/fieldTrip';
import { activities, recordedSights } from '@/systems/exploration/sights';
import { route, offsetTo, landings, longitude, circumference, westEdge } from '@/systems/exploration/survey';
import type { FieldTripState } from '@/systems/exploration/fieldTrip';
import { audioManager } from '@/systems/AudioManager';
import { radioSetting } from '@/config/story/chapters';
import { story } from '@/config/story/catalog';
import { landmarkFrame } from './landmarks';
import { paintSpecies } from './wildlife';
import { routeMap } from './routeMap';
import { isImmersive, setImmersive, touchControls } from './panels';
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
  const tabs = h('div', { className: 'ui-tabs folio__tabs', 'aria-label': 'Discovery categories', role: 'group' });
  const notes = h('div', { className: 'folio__notes' });
  const view = h('div', { className: 'folio__body' }, list, details);
  const panorama = h('div', { className: 'folio__map' }, map);
  const nav = h('p', { className: 'folio__legend' });
  const dialog = h('dialog', { className: 'ui-panel folio', 'aria-label': 'Explorer’s Journal' });
  let playAfterClose = false;
  const hull = visit?.hull ?? getSelectedShipHull();
  function dismiss() {
    observer.disconnect();
    audioManager.speech.stop();
    dialog.close();
    dialog.remove();
    close?.();
    if (playAfterClose) replay?.();
  }
  const routeStart = j?.rover.landing ?? 0;
  const visited = visit?.tools.mapped ?? explored(level);
  const context = { world, points, mask: visit?.mask ?? mask, journey: j, trip: visit?.trip };
  const full = atlas.completed >= journalGoals.navigation;
  const exact = (id: Site) =>
    full ||
    pinned(level) === id ||
    !!(mask & (1 << id)) ||
    id === site.homecoming ||
    id === site.circuit ||
    (!!j?.onTrail && id === site.wonder);
  const count = surveysFound(mask);
  let viewpoint: number | undefined;
  const drawMap = () =>
    routeMap(map, {
      world,
      mask,
      visited,
      ports: atlas.ports[level - 1],
      points,
      focus: viewpoint ?? (exact(current) ? navigate(current, context).at : undefined),
      land: routeStart,
      position: j?.rover.x,
      storm: visit?.storm,
      full,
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
  const footer = h(
    'footer',
    {},
    h('span', {}, touchControls() ? 'Hold the action button to sweep.' : 'Hold E to sweep · J closes the Journal.')
  );
  if (visit) {
    const style = key('Immersive HUD', () => {
      setImmersive(!isImmersive());
      mode();
    });
    function mode() {
      style.setAttribute('aria-pressed', String(isImmersive()));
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
  const frame = h('div', { className: 'ui-frame', 'aria-hidden': 'true' });
  const scroll = h('div', { className: 'folio__scroll' }, panorama, nav, tabs, view, notes);
  dialog.append(frame, header, scroll, footer);
  let groupIndex = -1;
  let current: Site = pinned(level) ?? entries.find((id) => !(mask & (1 << id))) ?? site.first;
  function select(id: Site) {
    dialog.removeAttribute('data-sights');
    viewpoint = undefined;
    current = id;
    const known = !!(mask & (1 << id)),
      tracked = pinned(level) === id;
    const category = groups.findIndex((group) => group.items.some((n) => n === id));
    Array.from(tabs.children).forEach((tab, i) => tab.setAttribute('aria-pressed', String(category === i)));
    notes.hidden = true;
    view.hidden = false;
    const { distance: d, region } = navigate(id, context);
    if (dialog.open) drawMap();

    const circuit = j
      ? Math.round(j.circuitProgress * 100) + '% of this lap'
      : 'Landing sites ' + surveysFound(atlas.ports[level - 1]) + '/3';
    nav.textContent =
      (exact(id) ? (j ? '▼ Target   ▲ You' : '▼ Target') : 'Search') +
      '   ·   ' +
      (!exact(id)
        ? region
        : id === site.homecoming && !(context.mask & flags.homecoming) && j && !j.departed
          ? 'Travel 50 m out'
          : id === site.circuit && !j?.restarting
            ? 'Either direction'
            : Math.abs(d) < 10
              ? 'At target'
              : (d < 0 ? 'West' : 'East') + ' ' + Math.round(Math.abs(d) / 10) + ' m') +
      '   ·   ' +
      circuit;
    const rows = groups[category].items;
    if (groupIndex !== category) {
      groupIndex = category;
      list.replaceChildren(
        ...rows.map((n) => {
          const done = !!(mask & (1 << n));
          return h(
            'button',
            {
              type: 'button',
              onclick: () => select(n),
              'aria-label': title(world, n) + (done ? ', discovered' : ', missing'),
            },
            h('span', {}, done ? '✓' : '·'),
            title(world, n),
            n === pinned(level) && h('small', {}, 'PIN')
          );
        })
      );
    }
    rows.forEach((n, i) => list.children[i].setAttribute('aria-pressed', String(n === id)));
    const action = key(
      tracked ? 'Clear bearing' : 'Set bearing',
      () => {
        if (visit) visit.tools.sights.tracked = undefined;
        pin(level, tracked ? undefined : id);
        dismiss();
      },
      'ui-btn--primary'
    );
    let status = known ? 'RECOVERED' : 'FIELD CLUE';
    if (visit && known && !(visit.mask & (1 << id))) status += ' · Available this run';
    const hint = clue(id, context);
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
    viewpoint = undefined;
    if (dialog.open) drawMap();
    dialog.removeAttribute('data-sights');
    notes.hidden = false;
    view.hidden = true;
    Array.from(tabs.children).forEach((tab, i) => tab.setAttribute('aria-pressed', String(i === groups.length)));
    const total = atlas.completed;
    const rewards = h('div', {}, h('h2', {}, 'Survey rewards'));
    for (const [needed, reward] of milestones)
      rewards.append(h('p', {}, (total >= needed ? '✓ ' : needed + ' worlds · ') + reward));
    const records = h('div', {}, h('h2', {}, 'Kestrel · ' + total + '/' + atlas.all.length + ' fragments'));
    for (const [i, bits] of atlas.all.entries())
      if (bits === allDiscoveries)
        records.append(
          h('p', {}, h('strong', {}, String(i + 1).padStart(2, '0') + '  '), trails[surfaces[i].event].fragment)
        );
    if (!total) records.append(h('p', {}, 'Complete a planet to recover a fragment of Kestrel’s transmission.'));
    if (total >= journalGoals.recording) {
      const line = h('p', {}, story.script.trailArchive[1]);
      records.firstElementChild!.after(
        key('Lost recording', () => {
          line.hidden = false;
          if (radioSetting.get() === 'full') audioManager.speech.play('trailArchive');
        }),
        line
      );
      line.hidden = true;
    }
    if (total >= journalGoals.coordinates)
      records.append(
        h(
          'p',
          {},
          total === atlas.all.length
            ? 'The missing day is ready in the Atlas.'
            : 'Signal traced to Solenne. Finish the last world to open The missing day in the Atlas.'
        )
      );
    notes.replaceChildren(rewards, records);
  }
  function tab(label: string, onclick: () => void) {
    tabs.append(h('button', { type: 'button', className: 'ui-tab', onclick }, label));
  }
  for (const group of groups) {
    const n = group.items.filter((i) => mask & (1 << i)).length;
    tab(group.name + '  ' + n + '/' + group.items.length, () =>
      select(group.items.find((i) => !(mask & (1 << i))) ?? group.items[0])
    );
  }
  tab('Transmission', archive);
  const album = recordedSights(level);
  function showSight(i: number) {
    dialog.setAttribute('data-sights', '');
    const refocus = list.contains(document.activeElement);
    const following = visit?.tools.sights.tracked === i;
    groupIndex = -1;
    const places = sights[world.event];
    const [at, when, title, story] = places[i];
    viewpoint = at;
    const d = offsetTo(j?.rover.x ?? landings[i], at);
    nav.textContent =
      regions[world.event][i] +
      ' · ' +
      Math.round(Math.abs(d) / 10) +
      ' m ' +
      (d < 0 ? 'west' : 'east') +
      (j ? '' : ' of landing');
    Array.from(tabs.children).forEach((tab) => tab.setAttribute('aria-pressed', String(tab === tabs.lastElementChild)));
    notes.hidden = true;
    view.hidden = false;
    list.replaceChildren(
      ...places.map((s, k) =>
        h(
          'button',
          { type: 'button', onclick: () => showSight(k), 'aria-pressed': String(i === k) },
          h('span', {}, album & (1 << k) ? '✓' : '·'),
          s[2]
        )
      )
    );
    details.replaceChildren(
      h(
        'div',
        { className: 'folio__copy' },
        h('small', {}, hours[when] + ' · ' + activities[i] + (album & (1 << i) ? ' · Recorded' : '')),
        h('h2', {}, title),
        h('p', {}, story),
        h('p', {}, 'Follow the light on the main route. You can change the time at the sight.'),
        visit &&
          key(
            following ? 'Clear bearing' : 'Track sight',
            () => {
              pin(level);
              visit.tools.sights.tracked = following ? undefined : (i as Region);
              dismiss();
            },
            'ui-btn--primary'
          )
      )
    );
    if (refocus) (list.children[i] as HTMLButtonElement).focus({ preventScroll: true });
    if (dialog.open) drawMap();
  }
  tab('Sights  ' + surveysFound(album) + '/3', () => showSight([0, 1, 2].find((i) => !(album & (1 << i))) ?? 0));
  map.onclick = (e) => {
    const box = map.getBoundingClientRect();
    const x = longitude(westEdge + ((e.clientX - box.left) / box.width) * circumference);
    select(markerAt(x, context));
  };
  // Finish teardown in the input event. Waiting for the queued close event
  // would clear movement keys pressed immediately after the dialog closed.
  dialog.oncancel = (e) => {
    e.preventDefault();
    dismiss();
  };
  dialog.onkeydown = (e) => {
    if (e.code === 'KeyJ' && !e.repeat) dismiss();
  };
  layer.append(dialog);
  if (visit?.tools.sights.tracked !== undefined) showSight(visit.tools.sights.tracked);
  else select(current);
  dialog.showModal();
  (list.querySelector('[aria-pressed=true]') as HTMLButtonElement).focus({ preventScroll: true });
  observer.observe(map);
}
