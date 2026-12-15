import Phaser from 'phaser';
import { atlas, recordDiscovery, roverPaint } from '@/config/atlas';
import { getLevelConfig } from '@/config/LevelsConfig';
import { getBackgroundMotion } from '@/config/motionSettings';
import { getShipHull, type ShipHullId } from '@/config/shipHulls';
import { radioSetting } from '@/config/story/chapters';
import { story } from '@/config/story/catalog';
import { minerals, surfaces } from '@/config/surfaces';
import { audioManager } from '@/systems/AudioManager';
import { Rover } from '@/systems/exploration/rover';
import { cargo, route, siteName, target } from '@/systems/exploration/survey';
import { h } from '@/ui/dom';
import { prefersReducedMotion } from '@/utils/device';
import { receiver } from '../cinematics/radio';
import { key } from './key';
import { controls } from './controls';
import { surfaceScore } from './music';
import { firstLamp } from './firstLamp';
import { surfaceVista } from './vista';
import { instrument, hours, phase } from './instruments';

export function expedition(
  scene: Phaser.Scene,
  layer: HTMLElement,
  level: number,
  hull: ShipHullId,
  origin: boolean,
  bay: boolean,
  exit: () => void
) {
  const world = surfaces[level - 1];
  const config = getLevelConfig(level);
  const still = prefersReducedMotion() || getBackgroundMotion() === 'still';

  const hud = controls(layer, config.planetName, world.vehicle, getShipHull(hull).name, (action) => {
    if (mode === 'film' || mode === 'landing' || mode === 'recall') {
      if (action === 'skip' || action === 'pause') {
        if (mode === 'landing') land();
        else finish();
      }
      return;
    }
    if (mode === 'hidden') {
      restore();
      return;
    }
    if (action === 'pause') {
      if (mode === 'drive') pause();
      else restore();
      return;
    }
    if (mode !== 'drive') return;
    if (action === 'recall') leave();
    if (action === 'photo') photo();
    if (action === 'scan') scan();
    if (action === 'clock') {
      hour = (Math.floor((hour + 3) / 6) * 6 + 6) % 24;
      refresh = 0;
    }
  });
  const title = h(
    'div',
    { className: 'field__title' },
    h('small', {}, origin ? 'THE FIRST EXPLORERS' : config.planetName),
    h('h1', {}, origin ? 'The first lamp' : world.title)
  );
  layer.append(title);

  type Mode = 'landing' | 'drive' | 'panel' | 'recall' | 'hidden' | 'film';
  let mode: Mode = origin ? 'film' : 'landing';
  let hour = 10 + (level % 5);
  let time = 0,
    arrival = 0,
    eventTime = 99,
    scanTime = 2,
    noteTime = 0;
  let done = false;

  let refresh = 0;

  const music = surfaceScore(config.music.stage, world);
  audioManager.init();
  audioManager.startMusic(music);
  audioManager.setMusicIntensity(0.35);
  hud.hud.hidden = true;
  hud.skip.textContent = origin ? 'Skip film' : 'Skip landing';
  const finish = () => {
    if (!done) {
      done = true;
      exit();
    }
  };
  function destroy() {
    hud.destroy();
    audioManager.setPaused('gameplay', false);
  }
  if (origin) {
    const movie = firstLamp(scene, hull, layer, still, finish);
    return { update: (dt: number) => movie(dt, title), destroy };
  }
  const points = route(level);
  const book = atlas();
  let mask = book[level - 1];
  const rover = new Rover(world, cargo(book));
  const radio = receiver();
  layer.append(radio.node);
  const draw = surfaceVista(scene, rover, points, hull, roverPaint(book).colour, bay);
  function land() {
    arrival = 1;
    title.hidden = hud.skip.hidden = true;
    hud.hud.hidden = false;
    mode = 'drive';
    note(world.title, 'Follow the bearing. Scan near a signal to investigate.', 5);
  }
  function leave() {
    restore();
    mode = 'recall';
    hud.note.hidden = hud.hud.hidden = radio.node.hidden = true;
    hud.skip.hidden = false;
    hud.skip.textContent = 'Skip departure';
    audioManager.speech.stop();
    audioManager.playSfx('undock');
  }
  function note(name: string, body: string, duration = 6) {
    if (!radio.node.hidden) {
      audioManager.speech.stop();
      radio.node.hidden = true;
    }
    hud.note.replaceChildren(h('strong', {}, name), h('span', {}, body));
    hud.note.hidden = false;
    noteTime = duration;
  }
  function panel(name: string, ...parts: HTMLElement[]) {
    hud.clear();
    mode = 'panel';
    hud.hud.inert = true;
    hud.modal.hidden = false;
    const card = h(
      'section',
      {
        role: 'dialog',
        'aria-label': name,
        'aria-modal': 'true',
        tabIndex: -1,
        className: 'ui-panel ui-sheet field__panel',
      },
      h('div', { className: 'ui-frame', 'aria-hidden': 'true' }),
      h('h2', { className: 'ui-heading' }, name),
      ...parts
    );
    hud.modal.replaceChildren(card);
    card.focus({ preventScroll: true });
  }
  function restore() {
    hud.clear();
    hud.modal.hidden = true;
    hud.modal.replaceChildren();
    hud.hud.inert = hud.hud.hidden = false;
    layer.onclick = null;
    mode = 'drive';
    audioManager.setPaused('gameplay', false);
  }
  function pause() {
    audioManager.setPaused('gameplay', true);
    panel(
      world.title,
      h(
        'p',
        {},
        'Move with A/D or arrows. Hold S to brake, Space to boost, E to scan. ' +
          (world.vehicle === 'Flight' ? 'W climbs and S descends. ' : '') +
          'T changes time. P opens the camera.'
      ),
      key('Resume', restore, 'ui-btn--primary'),
      key('Recall ship', leave)
    );
  }
  function photo() {
    panel(
      'Photo mode',
      h('p', {}, 'Save a clean postcard to this device, or hide the controls. Tap the view or press Esc to return.'),
      key(
        'Save PNG',
        () => {
          scene.game.events.once(Phaser.Core.Events.POST_RENDER, () => {
            scene.game.canvas.toBlob((blob) => {
              if (!blob) return;
              const url = URL.createObjectURL(blob);
              h('a', { href: url, download: config.planetName + '.png' }).click();
              window.setTimeout(() => URL.revokeObjectURL(url), 10000);
            });
          });
        },
        'ui-btn--primary'
      ),
      key('Hide controls', () => {
        hud.modal.hidden = hud.hud.hidden = hud.note.hidden = radio.node.hidden = true;
        mode = 'hidden';
        layer.onclick = (event) => {
          if (event.target === layer) restore();
        };
      }),
      key('Back', restore)
    );
  }
  function find(index: number) {
    const fresh = !(mask & (1 << index));
    if (fresh) {
      const updated = recordDiscovery(level, index);
      mask = updated[level - 1];
      rover.kit = cargo(updated);
    }
    if (index === 2) {
      eventTime = 0;
      audioManager.setMusicIntensity(0.75);
      if (radioSetting.get() !== 'off') {
        radio.speak(world.line);
        hud.note.hidden = true;
        noteTime = story.recordings[world.line][1] / 1000 + 1;
        return;
      }
    }
    const label = siteName(world, index);
    const detail = index < 3 ? world.log[index] : minerals[world.samples[index - 3]];
    note((fresh ? 'Recovered · ' : '') + label, detail);
  }
  function tune() {
    const device = instrument(
      world,
      level,
      hour,
      (newHour) => {
        hour = newHour;
        draw(time, hour, eventTime, 2, mask, arrival, false, false);
      },
      () => {
        restore();
        find(2);
      }
    );
    panel(world.task, device, key('Keep exploring', restore));
  }
  function nearby() {
    return points.findIndex((x) => Math.abs(rover.x - x) < 155 + rover.kit.Resonance * 14);
  }
  function scan() {
    const index = nearby();
    scanTime = 0;
    audioManager.playDiscoveryNote(world.chord[Math.max(0, index) % 3], 0.65);
    if (index < 0) {
      const next = target(points, rover.x, mask);
      if (next < 0) note('Survey complete', 'Return to the relay to repeat the event, or recall your ship.');
      else note(siteName(world, next), points[next] > rover.x ? 'Signal to the right ›' : '‹ Signal to the left', 3);
      return;
    }
    rover.speed = 0;
    refresh = 0;
    if (index === 2 && !(mask & 4)) {
      if ((mask & 3) !== 3) note('Two links required', 'Scan both earlier landmarks to power this relay.');
      else tune();
    } else find(index);
  }
  function update(dt: number) {
    if (done || mode === 'panel') return;
    if (!still) time += dt;
    let boost = false;
    if (mode === 'landing') {
      arrival += still ? 1 : dt / 3.6;
      if (arrival >= 1) land();
    } else if (mode === 'recall') {
      arrival -= still ? 1 : dt / 3;
      if (arrival <= 0) {
        finish();
        return;
      }
    } else if (mode === 'drive') {
      const input = hud.read();
      boost = input.boost;
      rover.step(dt, input, world.event === 'gravity' && eventTime < 12);
      if (!still) hour = (hour + dt / 15) % 24;
      refresh -= dt;
      if (refresh <= 0) {
        refresh = 0.08;
        const index = nearby();
        const next = target(points, rover.x, mask);
        const inRange = index >= 0 && !(mask & (1 << index));
        const n = inRange ? index : next;
        const hint =
          n < 0
            ? 'All signals found'
            : siteName(world, n) +
              (inRange
                ? '  ·  In range'
                : '   ' + (points[n] < rover.x ? '◀ ' : '▶ ') + Math.round(Math.abs(rover.x - points[n]) / 10) + ' m');
        const label = hint + '   /   ' + Array.from({ length: 5 }, (_, i) => (mask & (1 << i) ? '◆' : '◇')).join('');
        if (hud.nav.textContent !== label) hud.nav.textContent = label;
        const clock =
          hours[phase(hour)] +
          ' ' +
          String(Math.floor(hour)).padStart(2, '0') +
          ':' +
          String(Math.floor((hour % 1) * 60)).padStart(2, '0');
        if (hud.time.textContent !== clock) hud.time.textContent = clock;
        const verb =
          index < 0 ? 'Scan' : index === 2 ? 'Relay' : mask & (1 << index) ? 'Review' : index < 3 ? 'Read' : 'Collect';
        if (hud.scan.textContent !== verb) hud.scan.textContent = verb;
      }
    }
    eventTime += dt;
    scanTime += dt;
    noteTime -= dt;
    if (noteTime <= 0 && !audioManager.speech.speaking) {
      radio.node.hidden = hud.note.hidden = true;
    }
    if (eventTime >= 14 && eventTime - dt < 14) audioManager.setMusicIntensity(0.35);
    draw(
      time,
      hour,
      still && eventTime < 14 ? 7 : eventTime,
      still ? 2 : scanTime,
      mask,
      arrival,
      mode === 'recall',
      boost
    );
  }
  return { update, destroy };
}
