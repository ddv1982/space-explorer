import { refreshDashboard } from './dashboard';
import Phaser from 'phaser';
import { atlas, roverPaint } from '@/config/atlas';
import { getLevelConfig } from '@/config/LevelsConfig';
import { getBackgroundMotion } from '@/config/motionSettings';
import { getShipHull, type ShipHullId } from '@/config/shipHulls';
import { radioSetting } from '@/config/story/chapters';
import { story } from '@/config/story/catalog';
import { minerals, surfaces } from '@/config/surfaces';
import { audioManager } from '@/systems/AudioManager';
import { regions, landings, regionAt, type Region } from '@/config/regions';
import { fieldLog } from './fieldLog';
import type { Weather } from './navigation';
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
import { instrument } from './instruments';

export function expedition(
  scene: Phaser.Scene,
  layer: HTMLElement,
  level: number,
  hull: ShipHullId,
  run: boolean,
  exit: () => void,
  destination: { region: Region; weather: Weather } | null
) {
  const origin = !destination;
  const region = destination?.region ?? 0;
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
    if (action === 'recall') recall();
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
    h('h1', {}, origin ? 'The first lamp' : regions[world.event][region])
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
  hud.bar.hidden = true;
  hud.skip.textContent = origin ? 'Skip film' : 'Skip landing';
  const finish = () => {
    if (!done) {
      done = true;
      exit();
    }
  };
  function destroy() {
    audioManager.flight.stop();
    hud.destroy();
    audioManager.setPaused('gameplay', false);
  }
  if (!destination) {
    const movie = firstLamp(scene, world, hull, layer, still, finish);
    return { update: (dt: number) => movie(dt, title), destroy };
  }
  const points = route(level);
  const book = atlas();
  const log = fieldLog(scene, level, run);
  hud.telemetry.append(log.score);
  const rover = new Rover(world, cargo(book), landings[region]);
  if (!still) {
    audioManager.flight.play('descent');
    if (!rover.spec.lift) audioManager.flight.prepare('touchdown');
  }
  audioManager.flight.prepare('recall');
  const radio = receiver();
  layer.append(radio.node);
  const draw = surfaceVista(scene, rover, points, hull, roverPaint(book).colour, run, destination.weather);
  function land() {
    if (arrival < 1) audioManager.flight.stop();
    arrival = 1;
    title.hidden = hud.skip.hidden = true;
    hud.bar.hidden = false;
    mode = 'drive';
    refreshDashboard(hud, rover, points, nearby(), nextSite(), log.mask, hour);
    note(
      regions[world.event][region],
      region === 1
        ? 'Follow the weather signal. Scan the front to calm it.'
        : 'Follow the bearing. Scan near a signal to investigate.',
      5
    );
  }
  function recall() {
    const choices = log.choices(leave);
    if (!choices.length) return leave();
    panel(
      'Next sector',
      h('p', {}, 'Equip one bonus for the next mission.'),
      ...choices,
      key('Recall without changing', leave),
      key('Keep exploring', restore)
    );
  }
  function leave() {
    restore();
    mode = 'recall';
    hud.note.hidden = hud.bar.hidden = radio.node.hidden = true;
    hud.skip.hidden = false;
    hud.skip.textContent = 'Skip departure';
    audioManager.speech.stop();
    if (!still) audioManager.flight.play('recall');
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
    hud.bar.inert = true;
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
    hud.bar.inert = hud.bar.hidden = false;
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
      key('Recall ship', recall)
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
        hud.modal.hidden = hud.bar.hidden = hud.note.hidden = radio.node.hidden = true;
        mode = 'hidden';
        layer.onclick = (event) => {
          if (event.target === layer) restore();
        };
      }),
      key('Back', restore)
    );
  }
  function find(index: number) {
    const fresh = !(log.mask & (1 << index));
    const award = log.recover(index);
    if (index === 3 || index === 4) rover.kit = cargo(atlas());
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
    const detail =
      index === 6
        ? regions[world.event][5]
        : index === 5
          ? 'Station restored. Local weather easing.'
          : index < 3
            ? world.log[index]
            : minerals[world.samples[index - 3]];
    note((fresh ? 'Recovered · ' : '') + label + (award ? '  /  ' + award : ''), detail);
  }
  function tune() {
    const device = instrument(
      world,
      level,
      hour,
      (newHour) => {
        hour = newHour;
        draw(time, hour, eventTime, 2, log.journal, arrival, false, false);
      },
      () => {
        restore();
        find(2);
      }
    );
    panel(world.task, device, key('Keep exploring', restore));
  }
  function nextSite() {
    if (regionAt(rover.x) === 1 && !(log.mask & 32)) return 5;
    return target(points, rover.x, log.mask);
  }
  function nearby() {
    return points.findIndex((x) => Math.abs(rover.x - x) < 155 + rover.kit.Resonance * 14);
  }
  function scan() {
    const index = nearby();
    scanTime = 0;
    audioManager.playDiscoveryNote(world.chord[Math.max(0, index) % 3], 0.65);
    if (index < 0) {
      const next = nextSite();
      if (next < 0) note('Survey complete', 'Return to the relay to repeat the event, or recall your ship.');
      else note(siteName(world, next), points[next] > rover.x ? 'Signal to the right ›' : '‹ Signal to the left', 3);
      return;
    }
    rover.speed = 0;
    refresh = 0;
    if (index === 2 && !(log.mask & 4)) {
      if ((log.mask & 3) !== 3) note('Two links required', 'Scan both earlier landmarks to power this relay.');
      else tune();
    } else find(index);
  }
  function update(dt: number) {
    if (done || mode === 'panel') return;
    if (!still) time += dt;
    let boost = false;
    if (mode === 'landing') {
      const before = arrival;
      arrival += still ? 1 : dt / 3.6;
      if (!still && !rover.spec.lift && before < 0.695 && arrival >= 0.695) audioManager.flight.play('touchdown');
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
        refreshDashboard(hud, rover, points, nearby(), nextSite(), log.mask, hour);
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
      log.journal,
      arrival,
      mode === 'recall',
      boost
    );
  }
  return { update, destroy };
}
