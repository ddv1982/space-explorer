import { choice, direction, navigate } from '@/ui/navigation';
import { hints } from '@/config/fieldGuide';
import { pausedCanvas } from '../shared/pausedCanvas';
import { approachSeconds } from '@/systems/exploration/landing';
import { flightControls } from './flightControls';
import { hullTint } from '@/config/mastery';
import { getBackgroundMotion } from '@/config/motionSettings';
import { prefersReducedMotion } from '@/utils/device';
import { ease } from '@/systems/flight/passage';
import { Starfield } from '@/systems/parallax/Starfield';
import type Phaser from 'phaser';
import { site } from '@/config/discoveries';
import { readAtlas, charted } from '@/config/atlas';
import { getLevelConfig } from '@/config/LevelsConfig';
import { SECTOR_PATHS } from '@/config/flightPaths';
import { regions, type Region } from '@/config/regions';
import { surfaces } from '@/config/surfaces';
import { forecast } from '@/systems/weather/forecast';
import { sitePoints, surfacePoints } from '@/systems/exploration/rewards';
import type { PlayerStateData } from '@/systems/PlayerState';
import { h, measureInGame, releaseFocus } from '@/ui/dom';
import { createPlanet } from '../shared/orbit';
import { approachShip } from '../passage/vista';
import type { ShipHullId } from '@/config/shipHulls';
import { plateUrl } from './plates';
import { advanceKey, cinematicButton } from '@/ui/cinematic';
import { key } from './key';
import './navigation.css';

export type Weather = ReturnType<typeof forecast>;
export function navigation(
  scene: Phaser.Scene,
  layer: HTMLElement,
  level: number,
  state: PlayerStateData | undefined,
  weather: Weather | undefined,
  visit: (r: Region, f: Weather) => void,
  exit: () => void,
  initial: Region = 0,
  hull: ShipHullId = 'vanguard'
) {
  const world = surfaces[level - 1],
    plan = regions[world.event];
  const profile = SECTOR_PATHS[level - 1].weather;
  const seed = state?.runSeed ?? 0;
  const model = weather ?? forecast(profile, seed, level, false, state?.voyage?.mode === 'plus');
  const stars = new Starfield(scene, world.colour, -4);
  const craft = approachShip(scene, hull);
  if (!state) craft.image.setTint(hullTint(hull));
  craft.place(0, 0, 0, 0, 0, 0);
  const curtain = scene.add.rectangle(0, 0, 1, 1, 0x030916).setOrigin(0).setDepth(12).setVisible(false);
  const planet = createPlanet(scene, level, 1, false, undefined, seed, model);
  const snapshot = readAtlas();
  const journal = snapshot.all[level - 1];
  const mask = state ? (state.fieldwork?.claims[level - 1] ?? 0) : journal;
  const ports = snapshot.ports[level - 1] | charted(mask);
  const title = getLevelConfig(level).planetName;
  const map = h('div', { className: 'approach__map', 'aria-label': 'Select a region on ' + title, role: 'group' });
  const options = h('div', { className: 'approach__options' });
  let progress = 0,
    done = false;
  let screen: ReturnType<typeof pausedCanvas> | undefined;
  let playback: ReturnType<typeof flightControls> | undefined;
  function arrive() {
    if (done) return;
    done = true;
    playback?.hide();
    visit(chosen, model);
  }
  const skip = cinematicButton('Skip approach', 'Enter', arrive, 'field__skip');
  function fly() {
    if (progress || getBackgroundMotion() === 'still' || prefersReducedMotion()) {
      arrive();
      return;
    }
    screen = pausedCanvas(scene);
    playback = flightControls(screen, layer);
    progress = 0.001;
    releaseFocus(root);
    root.style.visibility = 'hidden';
    root.inert = true;
    layer.append(skip);
  }
  const button = key('', fly, 'ui-btn--primary');
  const summary = h('p', { className: 'approach__summary', role: 'status' });
  const rows = ([0, 1, 2] as const).filter((i) => ports & (1 << i));
  const preview = h('div', { className: 'approach__preview', 'aria-hidden': 'true' });
  const caption = h('span', {});
  let chosen: Region = rows.includes(initial) ? initial : 0;
  let shown = -1;
  function show(i: Region) {
    if (i === shown) return;
    shown = i;
    preview.replaceChildren(h('img', { src: plateUrl(level, i), alt: '' }), caption);
    caption.textContent = plan[i];
    markers.forEach(({ item, marker, n }) => {
      marker.toggleAttribute('data-preview', i === n);
      item.toggleAttribute('data-preview', i === n);
    });
  }
  const markers = rows.map((i) => {
    const name = plan[i],
      label = ['Calm approach', plan[3], 'Remote outpost'][i];
    const marker = h('button', {
      type: 'button',
      className: 'approach__pin',
      onclick: () => select(i),
      'aria-label': 'Select ' + name,
    });
    marker.tabIndex = -1;
    map.append(marker);
    const item = key('', () => select(i), 'approach__row');
    item.append(h('div', {}, h('strong', {}, name), h('span', {}, label)), h('span', { 'aria-hidden': 'true' }, '✓'));
    for (const element of [item, marker]) {
      element.onpointerenter = (e) => {
        if (e.pointerType === 'mouse') show(i);
      };
      element.onpointerleave = () => show(chosen);
      element.onfocus = () => show(i);
      element.onblur = () => show(chosen);
    }
    item.onkeydown = (e) => {
      if (e.code === 'Enter' && !e.repeat && chosen === i) {
        e.preventDefault();
        fly();
      }
    };
    options.append(item);
    return { item, marker, n: i };
  });
  const target = [
    [0.66, 0.35],
    [0.2, 0.35],
    [0.46, 0.75],
  ];
  function select(i: Region) {
    chosen = i;
    show(i);
    markers.forEach(({ item, marker, n }) => {
      choice(item, i === n);
      marker.setAttribute('aria-pressed', String(i === n));
    });
    button.textContent = 'Fly to ' + plan[i];
    const goal = [world.names[0], world.front.name, world.names[2]][i];
    const id = [site.first, site.station, site.relay] as const;
    const bit = 1 << id[i];
    summary.textContent =
      (mask & bit ? '✓ ' : '') +
      goal +
      '  ·  ' +
      (mask & bit
        ? 'Surveyed'
        : state
          ? '+' + sitePoints(state.fieldwork, level - 1, id[i]) + ' points'
          : 'Atlas discovery');
  }
  function place(i: number) {
    const el = markers.find((m) => m.n === i)?.marker;
    if (!el) return;
    const [x, y] = target[i];
    el.style.translate = `${x * 100}cqw ${y * 100}cqw`;
  }
  select(chosen);
  rows.forEach(place);
  function nearest(e: MouseEvent) {
    const rect = map.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width,
      y = (e.clientY - rect.top) / rect.height;
    const distance = (i: Region) => Math.hypot(target[i][0] - x, target[i][1] - y);
    return rows.reduce((best, n) => (distance(n) < distance(best) ? n : best), chosen);
  }
  map.onpointermove = (e) => {
    if (e.target === map && e.pointerType === 'mouse') show(nearest(e));
  };
  map.onpointerleave = () => show(chosen);
  map.onclick = (e) => {
    if (e.target === map) select(nearest(e));
    entry().focus({ preventScroll: true });
  };
  const panel = h(
    'section',
    { className: 'approach__panel' },
    h(
      'small',
      {},
      state
        ? 'SURFACE SCORE   ·   ' + surfacePoints(state.fieldwork, level - 1).toLocaleString('en-US')
        : 'ATLAS   /   FREE EXPLORATION'
    ),
    h('h1', {}, title),
    options,
    rows.length < 3 &&
      h(
        'p',
        { className: 'approach__hint' },
        rows.length === 1 ? hints.charted : 'Explore ' + plan[ports & 2 ? 2 : 1] + hints.chart
      ),
    summary,
    h('div', { className: 'approach__actions' }, button, key('Back', exit))
  );
  const root = h(
    'section',
    { className: 'approach', 'aria-label': 'Landing sites' },
    h('div', { className: 'approach__globe' }, map, preview),
    panel
  );
  layer.append(root);
  const move = navigate(panel, options);
  // With no alternative site, put Fly and Back one horizontal move apart.
  const entry = () => (rows.length === 1 ? button : markers[rows.indexOf(chosen)].item);
  entry().focus({ preventScroll: true });
  const press = (e: KeyboardEvent) => {
    if (e.repeat || e.altKey || e.metaKey || e.ctrlKey) return;
    if (progress) {
      if (e.code === 'Escape' || e.code === 'KeyP') playback?.button.click();
      advanceKey(e, skip);
      return;
    }
    if (e.code === 'Escape') exit();
    const code = direction(e);
    if (code) {
      // Reclaim focus after a background click without losing the first move.
      const outside = !panel.contains(document.activeElement);
      if (outside) entry().focus();
      if (options.contains(document.activeElement) && (code === 'ArrowLeft' || code === 'ArrowRight')) {
        move(e, code === 'ArrowLeft' ? 'ArrowUp' : 'ArrowDown');
      } else if (outside) move(e);
    }
    if (e.code === 'Enter' && !(e.target instanceof HTMLButtonElement)) fly();
  };
  window.addEventListener('keydown', press, true);
  let box = measureInGame(scene, map);
  const observer = new ResizeObserver(() => {
    box = measureInGame(scene, map);
  });
  root.addEventListener('scroll', () => {
    box = measureInGame(scene, map);
  });
  observer.observe(map);
  observer.observe(layer);
  return {
    update(dt: number) {
      if (done) return;
      const { width: w, height: h } = scene.scale;
      if (playback?.paused) dt = 0;
      stars.resize(w, h);
      if (progress) progress = Math.min(1, progress + dt / approachSeconds);
      const t = ease(progress),
        diameter = box.width + t * Math.max(w, h) * 2.65;
      const [u, v] = target[chosen];
      const x = (box.left + box.width * 0.5) * (1 - t) + (w * 0.5 + (0.5 - u) * diameter) * t;
      const y = (box.top + box.height * 0.5) * (1 - t) + (h * 0.5 + (0.5 - v) * diameter) * t;
      planet?.(x, y, diameter, 0xffffff, 1, dt * 1000);
      if (t === 1) {
        arrive();
        return;
      }
      if (progress) {
        curtain
          .setVisible(t > 0.73)
          .setDisplaySize(w, h)
          .setAlpha(ease((t - 0.73) / 0.22));
        const alpha = ease(t * 7) * (1 - ease((t - 0.86) / 0.14));
        craft.place(
          w * (0.5 + (u - 0.5) * 0.51 * t),
          h * (0.86 - 0.48 * t),
          Math.min(w, h) * (0.19 + 0.18 * t),
          (u - 0.5) * 1.6,
          0.68,
          alpha
        );
        return;
      }
      if (!(ports & 2)) return;
      const r = Math.min(0.415, model.radius * 0.5);
      // A thousandth of the map is less than a pixel even at its largest size.
      const px = Math.round((0.5 - Math.cos(model.angle) * r) * 1000) / 1000;
      const py = Math.round((0.5 - Math.sin(model.angle) * r) * 1000) / 1000;
      if (target[1][0] !== px || target[1][1] !== py) {
        target[1][0] = px;
        target[1][1] = py;
        place(1);
      }
    },
    destroy() {
      observer.disconnect();
      playback?.destroy();
      screen?.destroy();
      window.removeEventListener('keydown', press, true);
    },
  };
}
