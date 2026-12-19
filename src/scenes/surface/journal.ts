import { trails } from '@/config/trails';
import { choice, navigate as menuNavigation } from '@/ui/navigation';
import { getSelectedShipHull, type ShipHullId } from '@/config/shipHulls';
import { h } from '@/ui/dom';
import { key } from './key';
import { getLevelConfig } from '@/config/LevelsConfig';
import { type Atlas } from '@/config/atlas';
import { surfaces } from '@/config/surfaces';

import { journalGoals, flags, site, type Site } from '@/config/discoveries';
import { hints, groups, milestones } from '@/config/fieldGuide';
import { routeLegend, clue, title, routeMarkers, markerAt, navigate } from '@/systems/exploration/journal';
import { pin, pinned, cell, explored, type SurveyTools } from '@/systems/exploration/surveyTools';
import { sights } from '@/config/sights';
import { regions, type Region } from '@/config/regions';
import { hours } from '@/systems/exploration/fieldTrip';
import { activities, recordedSights } from '@/systems/exploration/sights';
import { route, offsetTo, longitude, circumference, westEdge } from '@/systems/exploration/survey';
import { audioManager } from '@/systems/AudioManager';
import { radioSetting } from '@/config/story/chapters';
import { story } from '@/config/story/catalog';
import { routeMap } from './routeMap';
import { isImmersive, setImmersive, touchControls } from './panels';
import { memoryPage, illustration, photo } from './memories';
import './journal.css';

interface BookOptions {
  level: number;
  atlas: Atlas;
  close?: () => void;
  visit?: { hull: ShipHullId; tools: SurveyTools; mask: number; storm: number };
  replay?: () => void;
  recording?: boolean;
}
export function openJournal(layer: HTMLElement, { level, atlas, visit, close, replay, recording }: BookOptions) {
  const world = surfaces[level - 1],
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
  function destroy() {
    observer.disconnect();
    audioManager.speech.stop();
    dialog.close();
    dialog.remove();
  }
  function dismiss() {
    destroy();
    close?.();
    if (playAfterClose) replay?.();
  }
  const routeStart = j?.rover.landing ?? 0;
  const visited = visit?.tools.mapped ?? explored(level);
  const context = { world, points, mask, journey: j };
  const full = atlas.completed >= journalGoals.navigation;
  const exact = (id: Site) =>
    full ||
    pinned(level) === id ||
    !!(mask & (1 << id)) ||
    id === site.homecoming ||
    id === site.circuit ||
    (!!j?.inWonder && id === site.wonder);
  const album = recordedSights(level);
  const photoPage = h('div', { className: 'folio__photo', hidden: true });
  const shot = photo(level);
  if (shot) photoPage.append(h('img', { src: shot, alt: 'Your photograph of ' + name, decoding: 'async' }));
  const places = sights[world.event];
  const sightMarkers = places.map(([at], id) => ({ at, id }));
  const markers = routeMarkers(context).filter(
    ({ at, id }) => full || mask & (flags.circuit | (1 << id)) || visited & (1 << cell(at))
  );
  const destinations = [...markers, { at: routeStart, id: site.homecoming }];
  let viewpoint: number | undefined;
  const target = () => viewpoint ?? (exact(current) ? navigate(current, context).at : undefined);
  const drawMap = () =>
    !panorama.hidden &&
    routeMap(map, {
      world,
      mask,
      visited,
      ports: atlas.ports[level - 1],
      markers: viewpoint === undefined ? markers : sightMarkers,
      recorded: viewpoint === undefined ? mask : album,
      focus: target(),
      land: routeStart,
      position: j?.rover.x,
      storm: visit?.storm ?? (album & 2 ? 0.68 : 1),
      repaired: !!(album & 2),
      full,
      station: points[site.station],
    });
  const observer = new ResizeObserver(drawMap);
  const subtitle = h('small', {}, 'EXPLORER’S JOURNAL   /   ' + String(level).padStart(2, '0'));
  const header = h('header', {}, h('div', {}, subtitle, h('h1', {}, name)), key('Close', dismiss));
  const footer = h('footer', {}, h('span', {}, touchControls() ? hints.sweep : hints.keys));
  if (visit) {
    const style = key('Immersive HUD', () => {
      setImmersive(!isImmersive());
      mode();
    });
    function mode() {
      style.setAttribute('aria-pressed', String(isImmersive()));
      style.title = hints.immersive;
    }
    mode();
    footer.append(style);
  }
  if (atlas.chapters[level - 1].complete && replay)
    footer.append(
      key('Replay finale', () => {
        playAfterClose = true;
        dismiss();
      })
    );
  const frame = h('div', { className: 'ui-frame', 'aria-hidden': 'true' });
  const albumPage = h('div', { hidden: true });
  const scroll = h('div', { className: 'folio__scroll' }, tabs, albumPage, panorama, nav, view, photoPage, notes);
  function markTab(index: number) {
    Array.from(tabs.children).forEach((tab, i) => choice(tab as HTMLElement, i === index));
  }
  function page(memory = false) {
    viewpoint = undefined;
    audioManager.speech.stop();
    photoPage.hidden = true;
    albumPage.hidden = !memory;
    panorama.hidden = nav.hidden = memory;
    dialog.removeAttribute('data-sights');
    if (memory) {
      notes.hidden = view.hidden = true;
      if (!albumPage.childElementCount)
        albumPage.append(
          memoryPage(
            level,
            atlas,
            album,
            (id) => {
              select(id);
              scroll.scrollTop = 0;
              (list.querySelector('[aria-pressed=true]') as HTMLButtonElement).focus({ preventScroll: true });
            },
            showSight
          )
        );
      markTab(0);
    }
  }
  dialog.append(frame, header, scroll, footer);
  let groupIndex = -1;
  let current: Site = pinned(level) ?? site.first;
  function returnTo(id: Site) {
    select(id);
    (list.firstElementChild as HTMLElement).focus();
  }
  function select(id: Site) {
    page();
    current = id;
    const known = !!(mask & (1 << id)),
      tracked = pinned(level) === id;
    const category = groups.findIndex((group) => group.items.some((n) => n === id));
    markTab(category + 1);
    notes.hidden = true;
    view.hidden = false;
    if (dialog.open) drawMap();

    nav.textContent = routeLegend(id, context, exact(id), atlas.ports[level - 1]);
    const rows = groups[category].items;
    photoPage.hidden = !shot || rows[0] !== site.circuit;
    if (groupIndex !== category) {
      groupIndex = category;
      list.replaceChildren(
        ...rows.map((n) => {
          const done = !!(mask & (1 << n));
          return h(
            'button',
            {
              type: 'button',
              className: 'ui-btn',
              onclick: () => select(n),
              'aria-label': title(world, n) + (done ? ', discovered' : ', missing'),
            },
            h('span', {}, done ? '✓' : '·'),
            title(world, n),
            n === pinned(level) && h('small', {}, 'PIN')
          );
        })
      );
      if (rows[0] === site.first)
        list.append(key('Sights', () => showSight([0, 1, 2].find((i) => !(album & (1 << i))) ?? 0)));
      if (rows[0] === site.circuit) list.append(key('Transmission', archive));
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
    const repeat = visit && known && !(visit.mask & (1 << id));
    if (repeat) status += ' · Available this run';
    const replaying = tracked && id === site.wonder && j && !j.completed;
    const hint = clue(id, context);
    details.replaceChildren(
      illustration(level, id, known, hull, navigate(id, context).at),
      h(
        'div',
        { className: 'folio__copy' },
        h('small', {}, status),
        h('h2', {}, title(world, id)),
        known &&
          (repeat || replaying) &&
          h('p', { className: 'folio__instruction' }, clue(id, { ...context, mask: 0 })),
        h('p', {}, hint),
        action
      )
    );
  }
  function archive() {
    page();
    panorama.hidden = nav.hidden = true;
    notes.hidden = false;
    view.hidden = true;
    markTab(groups.length);
    const total = atlas.completed;
    const rewards = h('div', {}, h('h2', {}, 'Worlds remembered'));
    for (const [needed, reward] of milestones)
      rewards.append(h('p', {}, (total >= needed ? '✓ ' : needed + ' worlds · ') + reward));
    const records = h('div', {}, h('h2', {}, 'Kestrel · ' + total + '/' + atlas.all.length + ' fragments'));
    rewards.append(h('p', {}, atlas.oriole ? '✓ Oriole' : hints.oriole));
    for (const [i, chapter] of atlas.chapters.entries())
      if (chapter.complete)
        records.append(
          h('p', {}, h('strong', {}, String(i + 1).padStart(2, '0') + '  '), trails[surfaces[i].event].fragment)
        );
    if (!total) records.append(h('p', {}, hints.fragment));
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
      records.append(h('p', {}, total === atlas.all.length ? hints.ready : hints.solenne));
    const back = key('Back to journey', () => returnTo(site.circuit));
    rewards.prepend(back);
    notes.replaceChildren(rewards, records);
    back.focus();
  }
  function tab(label: string, onclick: () => void) {
    tabs.append(h('button', { type: 'button', className: 'ui-tab', onclick }, label));
  }
  tab('Memories', () => page(true));
  for (const group of groups) {
    tab(group.name, () => select(group.items.find((i) => !(mask & (1 << i))) ?? group.items[0]));
  }

  let letterScroll: number | undefined;
  function showSight(i: number) {
    if (viewpoint === undefined) letterScroll = albumPage.hidden ? undefined : scroll.scrollTop;
    const refocus = list.contains(document.activeElement) || !albumPage.hidden;
    page();
    dialog.setAttribute('data-sights', '');
    const following = visit?.tools.sights.tracked === i;
    groupIndex = -1;
    const [at, when, title, story] = places[i];
    viewpoint = at;
    const d = offsetTo(j?.rover.x ?? routeStart, at);
    nav.textContent =
      regions[world.event][i] +
      ' · ' +
      Math.round(Math.abs(d) / 10) +
      ' m ' +
      (d < 0 ? 'west' : 'east') +
      (j ? '' : ' of first landing');
    markTab(1);
    notes.hidden = true;
    view.hidden = false;
    list.replaceChildren(
      ...places.map((s, k) =>
        h(
          'button',
          { type: 'button', className: 'ui-btn', onclick: () => showSight(k), 'aria-pressed': String(i === k) },
          h('span', {}, album & (1 << k) ? '✓' : '·'),
          s[2]
        )
      )
    );
    list.append(
      key(letterScroll === undefined ? 'Back to landscapes' : 'Back to Memories', () => {
        if (letterScroll === undefined) {
          select(current);
          (list.lastElementChild as HTMLElement).focus();
        } else {
          page(true);
          scroll.scrollTop = letterScroll;
          albumPage.querySelector<HTMLElement>('.folio__related')!.focus();
        }
      })
    );
    details.replaceChildren(
      h(
        'div',
        { className: 'folio__copy' },
        h('small', {}, hours[when] + ' · ' + activities[i] + (album & (1 << i) ? ' · Recorded' : '')),
        h('h2', {}, title),
        (i !== 2 || !!(album & 4)) && h('p', {}, story),
        h('p', {}, i === 2 ? hints.listen : hints.sight),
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
    if (refocus) {
      scroll.scrollTop = 0;
      (list.children[i] as HTMLButtonElement).focus();
    }
    if (dialog.open) drawMap();
  }
  map.onclick = (e) => {
    const box = map.getBoundingClientRect();
    const x = longitude(westEdge + ((e.clientX - box.left) / box.width) * circumference);
    if (viewpoint !== undefined) return showSight(markerAt(x, sightMarkers));
    const at = target();
    const i = markerAt(x, at === undefined ? destinations : [{ at, id: current }, ...destinations]);
    select(i as Site);
  };
  // Finish teardown in the input event. Waiting for the queued close event
  // would clear movement keys pressed immediately after the dialog closed.
  dialog.oncancel = (e) => {
    e.preventDefault();
    dismiss();
  };
  menuNavigation(dialog, tabs);
  dialog.onkeydown = (e) => {
    if (e.code !== 'KeyJ' && e.code !== 'Escape') return;
    // The flight keyboard can cancel native Escape. Keep the Atlas underneath open.
    e.preventDefault();
    e.stopPropagation();
    if (!e.repeat) dismiss();
  };
  layer.append(dialog);
  if (recording) {
    page(true);
    if (radioSetting.get() === 'full') audioManager.speech.play(world.line);
  } else if (visit?.tools.sights.tracked !== undefined) showSight(visit.tools.sights.tracked);
  else if (pinned(level) !== undefined) select(current);
  else page(true);
  dialog.showModal();
  ((albumPage.hidden ? list : tabs).querySelector('[aria-pressed=true]') as HTMLButtonElement).focus({
    preventScroll: true,
  });
  observer.observe(map);
  return destroy;
}
