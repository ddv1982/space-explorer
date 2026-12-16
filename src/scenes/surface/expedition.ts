import { trails } from '@/config/trails';
import { circuit, wonder, wildlife, homecoming } from '@/config/horizons';
import { Journey } from '@/systems/exploration/journey';
import { refreshDashboard } from './dashboard';
import type Phaser from 'phaser';
import { atlas, roverPaint, regionalBook } from '@/config/atlas';
import { getLevelConfig } from '@/config/LevelsConfig';
import { getBackgroundMotion } from '@/config/motionSettings';
import { getShipHull, type ShipHullId } from '@/config/shipHulls';
import { radioSetting } from '@/config/story/chapters';
import { captionMs } from '@/systems/narrative/dialogue';
import { minerals, surfaces } from '@/config/surfaces';
import { audioManager } from '@/systems/AudioManager';
import { regions, type Region } from '@/config/regions';
import { fieldLog } from './fieldLog';
import type { Weather } from './navigation';
import { Rover } from '@/systems/exploration/rover';
import { offsetTo, cargo, route, siteName, target, landings, regionAt } from '@/systems/exploration/survey';
import { h } from '@/ui/dom';
import { prefersReducedMotion } from '@/utils/device';
import { receiver } from '../cinematics/radio';
import { key } from './key';
import { controls } from './controls';
import { surfaceScore } from './music';
import { firstLamp } from './firstLamp';
import { surfaceVista } from './vista';
import { instrument } from './instruments';
import { hiddenPass, type HiddenPass } from '@/systems/exploration/pass';
import { postcard, showPanel } from './panels';
import { fieldTrip, nextHour } from '@/systems/exploration/fieldTrip';
import { getPlayerState } from '@/systems/PlayerState';
import { createStoredPreference } from '@/storage/storedPreference';

const bearings = createStoredPreference('space-explorer.bearings.v1', (value) => value !== false);

export function expedition(
  scene: Phaser.Scene,
  layer: HTMLElement,
  level: number,
  hull: ShipHullId,
  run: boolean,
  exit: () => void,
  destination: { region: Region; weather: Weather } | null,
  home = false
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
      hour = nextHour(hour);
      refresh = 0;
    }
  });
  const title = h(
    'div',
    { className: 'field__title' },
    h('small', {}, origin ? 'THE FIRST EXPLORERS' : config.planetName),
    h('h1', {}, home ? 'The long way home' : origin ? 'The first lamp' : regions[world.event][region])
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
  let pass: HiddenPass | undefined;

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
    const movie = firstLamp(scene, world, hull, layer, still, finish, home);
    return { update: (dt: number) => movie(dt, title), destroy };
  }
  const points = route(level);
  const book = atlas();
  const log = fieldLog(scene, level, run);
  hud.telemetry.append(log.score);
  const rover = new Rover(world, cargo(book), landings[region]);
  const journey = new Journey(rover);
  const trail = trails[world.event];
  if (!still) {
    audioManager.flight.play('descent');
    if (!rover.spec.lift) audioManager.flight.prepare('touchdown');
  }
  audioManager.flight.prepare('recall');
  const radio = receiver();
  layer.append(radio.node);
  const trip = fieldTrip(world, points[5], !!(log.mask & 32));
  const history = run ? getPlayerState(scene.registry) : undefined;
  const draw = surfaceVista(
    scene,
    rover,
    points,
    hull,
    roverPaint(book).colour,
    run,
    destination.weather,
    trip,
    journey,
    world.event === 'dawn'
      ? (history ? (history.fieldwork?.claims ?? []) : regionalBook(book)).filter((m) => m & (4 | 32)).length
      : 0
  );
  const shelter =
    history?.ferry === 'safe'
      ? 'Lark answers. The children have painted your ship on the shelter wall.'
      : history?.ferry === 'missing'
        ? 'A count stops halfway through. The mooring light stays on.'
        : undefined;
  hud.nav.hidden = !bearings.get();
  function dashboard() {
    refreshDashboard(hud, rover, points, nearby(), nextSite(), log.mask, hour, trip, journey);
    if (pass) {
      hud.nav.textContent =
        'Hidden pass  ' + (pass.direction > 0 ? '▶' : '◀') + ' ' + Math.round(pass.remaining(rover.x) / 10) + ' m';
      hud.scan.textContent = 'Exit';
    }
  }
  function changeTrack(x: number) {
    rover.relocate(x);
    hud.clear();
    refresh = 0;
    audioManager.playDiscoveryNote(world.chord[0] - 12, 0.44);
    // Keep the new ground separate from the tracks on the old road.
    draw(time, hour, eventTime, 2, log.journal, 0, false, false);
  }
  function exitPass(back: boolean) {
    if (!pass) return;
    const goal = back ? pass.from : pass.destination;
    pass = undefined;
    changeTrack(goal);
    dashboard();
    note(
      regions[world.event][regionAt(goal)],
      back ? 'Back on the main route.' : 'The passage opens. Scan to investigate.'
    );
  }
  function takePass() {
    restore();
    if (pass) return exitPass(true);
    journey.shortcut();
    pass = hiddenPass(rover.x, points);
    changeTrack(pass.mouth);
    rover.direction = pass.direction;
    dashboard();
    note(
      trip.plan.name,
      pass.direction > 0
        ? 'Follow the light east. Exit returns to the main route.'
        : 'Follow the light west. Exit returns to the main route.'
    );
  }
  function land() {
    if (arrival < 1) audioManager.flight.stop();
    arrival = 1;
    title.hidden = hud.skip.hidden = true;
    hud.bar.hidden = false;
    mode = 'drive';
    dashboard();
    note(
      regions[world.event][regionAt(rover.x)],
      regionAt(rover.x) === 1 && trip.progress < 1
        ? trip.plan.name + ' · ' + trip.clue
        : 'Travel either way and circle back to your landing lights. Recall is always available.',
      5
    );
  }
  function recall(boarding = false) {
    const depart = () => leave(boarding);
    const choices = log.choices(depart);
    if (!choices.length) return depart();
    panel(
      'Next sector',
      h('p', {}, 'Equip one bonus for the next mission.'),
      ...choices,
      key(boarding ? 'Board without changing' : 'Recall without changing', depart),
      key('Keep exploring', restore)
    );
  }
  function leave(boarding: boolean) {
    if (pass) exitPass(true);
    restore();
    journey.leave();
    mode = 'recall';
    hud.note.hidden = hud.bar.hidden = radio.node.hidden = true;
    hud.skip.hidden = false;
    hud.skip.textContent = 'Skip departure';
    audioManager.speech.stop();
    if (boarding) {
      rover.relocate(rover.landing);
      const award = log.recover(homecoming);
      note(
        getShipHull(hull).name + ' · Welcome back',
        (journey.lapped ? 'Full circuit logged. ' : '') + 'Survey data aboard.' + (award ? '  ' + award : ''),
        2.6
      );
      chime(0);
    }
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
    mode = 'panel';
    showPanel(hud, name, parts);
  }
  function restore() {
    hud.clear();
    hud.wake();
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
          'T changes time. P opens the camera. Stop to hide the controls. Tap to wake them.'
      ),
      h(
        'p',
        {},
        'Landing lights  ' +
          (journey.home < 0 ? '◀ ' : '▶ ') +
          Math.round(Math.abs(journey.home) / 10) +
          ' m · Watch for twin lamps to enter ' +
          trail.name +
          '.'
      ),
      key('Resume', restore, 'ui-btn--primary'),
      key(journey.wideView ? 'Standard camera' : 'Wide camera', () => {
        journey.wideView = !journey.wideView;
        restore();
      }),
      key(hud.nav.hidden ? 'Show bearings' : 'Hide bearings', () => {
        bearings.set(!!hud.nav.hidden);
        hud.nav.hidden = !hud.nav.hidden;
        restore();
      }),
      ...(!journey.onTrail && trip.progress === 1
        ? [
            key(
              pass ? 'Leave pass' : regionAt(rover.x) === 2 ? 'Return through the pass' : 'Take the hidden pass',
              takePass
            ),
          ]
        : []),
      key('Recall ship', () => recall())
    );
  }
  function photo() {
    panel(
      'Photo mode',
      ...postcard(
        scene,
        config.planetName,
        () => {
          hour = nextHour(hour);
          draw(time, hour, eventTime, 2, log.journal, arrival, false, false, !!pass);
          dashboard();
        },
        () => {
          hud.modal.hidden = hud.bar.hidden = hud.note.hidden = radio.node.hidden = true;
          mode = 'hidden';
          layer.onclick = (event) => {
            if (event.target === layer) restore();
          };
        },
        restore
      )
    );
  }
  function find(index: number) {
    const fresh = !(log.mask & (1 << index));
    const award = log.recover(index);
    if (index === 3 || index === 4) rover.kit = cargo(atlas());
    if (index === 2 || index === 5) {
      eventTime = 0;
      audioManager.setMusicIntensity(0.75);
      if (index === 2 && radioSetting.get() !== 'off') {
        radio.speak(world.line);
        hud.note.hidden = true;
        noteTime = captionMs(world.line) / 1000;
        return;
      }
    }
    const label = siteName(world, index);
    const detail =
      index === 6
        ? (world.event === 'beacon' && shelter) || regions[world.event][5]
        : index === 5
          ? (world.event === 'beacon' && shelter) || trip.plan.result + ' Hidden pass open in Pause.'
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
    if (trip.inRange(rover.x)) return 5;
    return points.findIndex(
      (x, i) => (i !== 5 || trip.progress === 1) && Math.abs(rover.x - x) < 155 + rover.kit.Resonance * 14
    );
  }
  function chime(i: number) {
    audioManager.playDiscoveryNote(world.chord[i % 3], 0.42);
  }
  function discover(index: number, name: string, text: string) {
    const award = log.recover(index);
    note(name + (award ? '  /  ' + award : ''), text);
    chime(1);
    refresh = 0;
  }
  function scan() {
    if (pass) return exitPass(true);
    refresh = 0;
    if (journey.onTrail) {
      journey.leave();
      note('Main route', 'Follow the coast back to your ship or continue your survey.', 3);
      return;
    }
    if (journey.canBoard) return recall(true);
    if (journey.fork >= 0) {
      journey.enter();
      hud.clear();
      note(trail.name, trail.clue);
      chime(0);
      return;
    }
    if (journey.guest) return discover(wildlife, trail.species, trail.behaviour);
    const index = nearby();
    scanTime = 0;
    audioManager.playDiscoveryNote(world.chord[Math.max(0, index) % 3], 0.65);
    if (index < 0) {
      const next = nextSite();
      if (next < 0)
        note(
          'Main survey complete',
          'Look for twin lamps on a side trail or study the wildlife west of the first landing.'
        );
      else if (next === 5) note(trip.plan.name, (offsetTo(rover.x, trip.x) < 0 ? 'West · ' : 'East · ') + trip.clue);
      else
        note(
          siteName(world, next),
          offsetTo(rover.x, points[next]) > 0 ? 'Signal to the right ›' : '‹ Signal to the left',
          3
        );
      return;
    }
    if (index === 5 && trip.progress === 1) {
      rover.speed = 0;
      panel(
        trip.plan.name,
        h('p', {}, trip.plan.result),
        key('Take the hidden pass', takePass, 'ui-btn--primary'),
        key('Keep exploring', restore)
      );
      return;
    }
    if (index === 5) {
      const result = trip.observe(rover, hour);
      if (result !== 'restored') {
        const direction = trip.x < rover.x ? 'West' : 'East';
        note(trip.plan.name, (result === 'retry' ? '' : direction + ' · ') + trip.clue);
        return;
      }
    }
    rover.speed = 0;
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
      rover.step(
        dt,
        input,
        world.event === 'gravity' &&
          !journey.onTrail &&
          (eventTime < 12 || (trip.progress > 0 && trip.progress < 1 && Math.abs(points[5] - rover.x) < 520))
      );
      hud.rest(dt, Math.abs(rover.speed) < 1 && !input.lift && !!radio.node.hidden && !!hud.note.hidden);
      if (pass) {
        const left = pass.remaining(rover.x);
        if (left <= 0 || left > 695) exitPass(left > 695);
      } else {
        const event = journey.step(dt, hour, chime);
        const here = regionAt(rover.x);
        if (!journey.onTrail && log.visit(here) && radio.node.hidden)
          note(regions[world.event][here], 'New landing charted. You can fly here directly next time.', 4);
        if (event === 'circuit')
          discover(circuit, 'Full circuit', 'Your landing lights are ahead. Board here or keep exploring.');
        if (event === 'wonder') {
          discover(wonder, trail.name, trail.memory);
          eventTime = 0;
          audioManager.setMusicIntensity(0.75);
        }
        if (event === 'exit' && hud.note.hidden) note('Main route', regions[world.event][here], 2);
      }
      if (!still) hour = (hour + dt / 15) % 24;
      refresh -= dt;
      if (refresh <= 0) {
        refresh = 0.08;
        dashboard();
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
      boost,
      !!pass
    );
  }
  return { update, destroy };
}
