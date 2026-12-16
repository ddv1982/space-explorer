import { flags, network, site } from '@/config/discoveries';
import { fieldSurvey } from './fieldSurvey';
import { notices } from './notices';
import { Journey } from '@/systems/exploration/journey';
import { refreshDashboard } from './dashboard';
import type Phaser from 'phaser';
import { readAtlas, roverPaint } from '@/config/atlas';
import { getLevelConfig } from '@/config/LevelsConfig';
import { getBackgroundMotion } from '@/config/motionSettings';
import { getShipHull, type ShipHullId } from '@/config/shipHulls';
import { surfaces } from '@/config/surfaces';
import { audioManager } from '@/systems/AudioManager';
import { regions, type Region } from '@/config/regions';
import { fieldLog } from './fieldLog';
import type { Weather } from './navigation';
import { Rover } from '@/systems/exploration/rover';
import { cargo, route, landings, regionAt } from '@/systems/exploration/survey';
import { h } from '@/ui/dom';
import { prefersReducedMotion } from '@/utils/device';
import { key } from './key';
import { controls } from './controls';
import { surfaceScore } from './music';
import { firstLamp } from './firstLamp';
import { surfaceVista } from './vista';
import { instrument } from './instruments';
import { bearings, pauseOptions, postcard, showPanel } from './panels';
import { fieldTrip, nextHour } from '@/systems/exploration/fieldTrip';
import { getPlayerState } from '@/systems/PlayerState';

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
    arrival = 0;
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
    const movie = firstLamp(scene, world, hull, layer, still, finish, home);
    return { update: (dt: number) => movie(dt, title), destroy };
  }
  const points = route(level);
  const snapshot = readAtlas();
  const log = fieldLog(scene, level, run, snapshot);
  hud.telemetry.append(log.score);
  const rover = new Rover(world, cargo(snapshot.book), landings[region]);
  const journey = new Journey(rover, hour);
  hud.nav.hidden = !bearings.get();

  if (!still) {
    audioManager.flight.play('descent');
    if (!rover.spec.lift) audioManager.flight.prepare('touchdown');
  }
  audioManager.flight.prepare('recall');
  const messages = notices(layer, hud.note);
  const { note } = messages;
  const trip = fieldTrip(world, points[site.station], !!(log.mask & flags.station));
  const history = run ? getPlayerState(scene.registry) : undefined;
  const draw = surfaceVista(
    scene,
    rover,
    points,
    hull,
    roverPaint(snapshot).colour,
    run,
    destination.weather,
    trip,
    journey,
    world.event === 'dawn'
      ? (history ? (history.fieldwork?.claims ?? []) : snapshot.all).filter((m) => m & network).length
      : 0
  );
  const survey = fieldSurvey(journey, points, trip, log, messages, history, {
    board: () => recall(true),
    tune,
    junction: () => {
      rover.speed = 0;
      panel(
        trip.plan.name,
        h('p', {}, trip.plan.result),
        key('Take the hidden pass', takePass, 'ui-btn--primary'),
        key('Keep exploring', restore)
      );
    },
    resetTrack: () => {
      hud.clear();
      audioManager.playDiscoveryNote(world.chord[0] - 12, 0.44);
      refresh = 0;
    },
  });
  function dashboard() {
    refreshDashboard(hud, journey, survey.guide(hour), log.mask, hour);
  }
  function takePass() {
    restore();
    survey.takePass();
    dashboard();
  }
  function scan() {
    const onTrail = journey.onTrail;
    survey.interact(hour);
    if (!onTrail && journey.onTrail) hud.clear();
    refresh = 0;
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
        : 'Circle back to your landing lights or recall anywhere.',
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
    if (survey.pass) survey.endPass(true);
    restore();
    journey.leave();
    mode = 'recall';
    hud.bar.hidden = true;
    messages.clear();
    hud.skip.hidden = false;
    hud.skip.textContent = 'Skip departure';
    if (boarding) {
      rover.relocate(rover.landing);
      const award = log.recover(site.homecoming);
      note(
        getShipHull(hull).name + ' · Welcome back',
        (journey.lapped ? 'Full circuit logged. ' : '') + 'Survey data aboard.' + (award ? '  ' + award : ''),
        2.6
      );
      audioManager.playDiscoveryNote(world.chord[0], 0.42);
    }
    if (!still) audioManager.flight.play('recall');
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
      ...pauseOptions(hud, journey, trip.progress === 1, !!survey.pass, restore, takePass),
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
          render();
          dashboard();
        },
        () => {
          hud.modal.hidden = hud.bar.hidden = true;
          messages.clear();
          mode = 'hidden';
          layer.onclick = (event) => {
            if (event.target === layer) restore();
          };
        },
        restore
      )
    );
  }
  function tune(complete: () => void) {
    const device = instrument(
      world,
      level,
      hour,
      (newHour) => {
        hour = newHour;
        render();
      },
      () => {
        restore();
        complete();
      }
    );
    panel(world.task, device, key('Keep exploring', restore));
  }
  function render(boost = false) {
    draw(
      time,
      hour,
      still && survey.eventTime < 14 ? 7 : survey.eventTime,
      still ? 2 : survey.scanTime,
      log.journal,
      arrival,
      mode === 'recall',
      boost,
      !!survey.pass
    );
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
          (survey.eventTime < 12 ||
            (trip.progress > 0 && trip.progress < 1 && Math.abs(points[site.station] - rover.x) < 520))
      );
      hud.rest(dt, Math.abs(rover.speed) < 1 && !input.lift && messages.quiet);
      survey.drive(dt, hour);
      if (!still) hour = (hour + dt / 15) % 24;
      refresh -= dt;
      if (refresh <= 0) {
        refresh = 0.08;
        dashboard();
      }
    }
    survey.tick(dt);
    messages.tick(dt);
    render(boost);
  }
  return { update, destroy };
}
