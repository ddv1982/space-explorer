import { landingSeconds } from '@/systems/exploration/landing';
import { flightControls } from './flightControls';
import { flightSound } from './flightSound';
import { openJournal } from './journal';
import { Frontier } from '@/systems/exploration/frontier';
import { SurveyTools } from '@/systems/exploration/surveyTools';
import { celebration, finale, missingDay, type AtlasFeature } from './features';
import { homecoming, requestDeparture } from './departure';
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
import { soundscape } from './soundscape';
import { surfaceVista } from './vista';
import { createFieldMenus } from './fieldMenus';
import { resolveVisitAction, type Visit } from './visit';
import { syncHud, touchControls, pauseOptions } from './panels';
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
  feature?: AtlasFeature
) {
  const origin = !destination;
  const home = feature === 'home';
  const region = destination?.region ?? 0;
  const world = surfaces[level - 1];
  const config = getLevelConfig(level);
  const still = prefersReducedMotion() || getBackgroundMotion() === 'still';

  const visit: Visit = { mode: origin ? 'film' : 'landing', hour: 10 + (level % 5) };
  const playback = destination && !still ? flightControls(scene, layer) : undefined;
  let sound: ReturnType<typeof flightSound>;
  let boarded = false;
  const actions = {
    toggleFlight: () => playback?.toggle(),
    land,
    finish,
    endShow,
    pause,
    recall,
    journal,
    scan,
    restore: () => menus.restore(),
    photo: () => menus.photo(config.planetName),
    trail() {
      if (journey.onTrail)
        menus.exitTrail(() => {
          survey.leaveTrail();
          dashboard();
        });
      else if (journey.atLaunch && !survey.pass) {
        hud.clear();
        survey.launchTrail(visit.hour);
        dashboard();
      }
    },
    sweep() {
      survey.sweep(visit.hour);
      refresh = 0;
    },
    clock() {
      visit.hour = nextHour(visit.hour);
      refresh = 0;
    },
  };
  const hud = controls(layer, config.planetName, world.vehicle, getShipHull(hull).name, (input) => {
    const action = resolveVisitAction(visit.mode, input);
    if (action) actions[action]();
  });
  const title = h(
    'div',
    { className: 'field__title' },
    h('small', {}, origin ? 'THE FIRST EXPLORERS' : config.planetName),
    h('h1', {}, home ? 'The long way home' : origin ? 'The first lamp' : regions[world.event][region])
  );
  layer.append(title);

  let time = 0,
    arrival = 0;
  let done = false;

  let refresh = 0;

  const music = surfaceScore(config.music.stage, world);
  audioManager.init();
  function score() {
    audioManager.startMusic(music.track);
    audioManager.setMusicIntensity(0.35);
  }
  if (origin || still) score();
  else audioManager.startMusic('ambient');

  hud.bar.hidden = true;
  hud.skip.textContent = origin ? 'Skip film' : 'Skip landing';
  function finish() {
    if (!done) {
      done = true;
      playback?.hide();
      exit();
    }
  }
  function destroy() {
    audioManager.flight.stop();
    sound?.stop();
    playback?.destroy();
    hud.destroy();
    audioManager.setPaused('gameplay', false);
  }
  if (!destination) {
    const movie =
      feature === 'replay'
        ? finale(scene, layer, world, hull, still, finish)
        : feature === 'echo'
          ? missingDay(scene, layer, world, hull, still, finish, hud, title)
          : firstLamp(scene, world, hull, layer, still, finish, home);
    return { update: (dt: number) => movie(dt, title), destroy };
  }
  const points = route(level);
  const snapshot = readAtlas();

  const rover = new Rover(world, cargo(snapshot.book), landings[region]);
  const journey = new Journey(rover, visit.hour);
  const kit = new SurveyTools(journey, snapshot.completed);
  const saveMap = () => kit.save();
  window.addEventListener('pagehide', saveMap);
  const log = fieldLog(scene, level, run, snapshot, kit, journal);
  hud.telemetry.append(log.score);

  if (!still) {
    sound = flightSound(!rover.spec.lift);
    audioManager.flight.prepare('descent');
    if (!rover.spec.lift) audioManager.flight.prepare('touchdown');
  }
  audioManager.flight.prepare('recall');
  const messages = notices(layer, hud.note);
  const { note } = messages;
  const trip = fieldTrip(world, points[site.station], !!(log.mask & flags.station));
  const history = run ? getPlayerState(scene.registry) : undefined;
  const frontier = new Frontier(world, level, region, snapshot.history[level - 1], history);
  const ambience = soundscape(kit, frontier);
  const weather = destination.weather;
  const draw = surfaceVista(
    scene,
    rover,
    points,
    hull,
    roverPaint(snapshot).colour,
    run,
    weather,
    trip,
    frontier,
    kit,
    world.event === 'dawn'
      ? (history ? (history.fieldwork?.claims ?? []) : snapshot.all).filter((m) => m & network).length
      : 0
  );
  const menus = createFieldMenus(scene, layer, hud, visit, kit, {
    idle: () => ambience?.idle(),
    clearNotice: messages.clear,
    redraw() {
      render();
      dashboard();
    },
  });
  const { panel, restore } = menus;
  const survey = fieldSurvey(kit, points, trip, log, messages, history, frontier, {
    setHour: (value) => {
      visit.hour = value;
    },
    trailStep() {
      if (hud.nav.hidden) note(journey.plan.name, journey.current[2]);
      else messages.clear();
      refresh = 0;
    },
    board: () => recall(true),
    sight: menus.sight,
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
  function journal() {
    if (visit.mode !== 'drive' && visit.mode !== 'panel') return;
    if (visit.mode === 'panel') restore();
    hud.clear();
    menus.suspend();
    messages.clear();
    kit.save();
    openJournal(layer, {
      level,
      atlas: snapshot,
      visit: { hull, tools: kit, mask: log.mask, storm: weather.activity },
      close: () => {
        restore();
        dashboard();
      },
      replay: () => startShow(log.takeCompletion() ? 'discovery' : 'replay'),
    });
  }
  let departing = false;
  const show = celebration(scene, layer, level, title, hud, messages);
  function startShow(reason: 'board' | 'discovery' | 'replay', award = '') {
    departing = reason === 'board';
    ambience?.idle();
    music.reprise();
    visit.mode = 'show';
    show.start(reason === 'replay' ? undefined : snapshot.completed, award);
  }
  function endShow() {
    show.stop();
    if (departing) {
      departing = false;
      leave(false, true);
    } else restore();
  }
  function dashboard() {
    // The chassis flips before it clears the lower notice area on short screens.
    if (journey.plan.path === 'inversion') layer.toggleAttribute('data-inverted', journey.inside > 0.62);
    syncHud(hud, kit);
    refreshDashboard(hud, journey, survey.guide(visit.hour), visit.hour, kit);
  }
  function takePass() {
    restore();
    survey.takePass();
    dashboard();
  }
  function scan() {
    const onTrail = journey.onTrail;
    survey.interact(visit.hour);
    if (!onTrail && journey.onTrail) hud.clear();
    refresh = 0;
  }
  function land() {
    if (arrival < 1) audioManager.flight.stop();
    playback?.hide();
    sound?.stop();
    sound = undefined;
    hud.clear();
    score();
    arrival = 1;
    log.arrive();
    title.hidden = hud.skip.hidden = true;
    hud.bar.hidden = false;
    visit.mode = 'drive';
    kit.update(0, visit.hour);
    dashboard();
    note(
      regions[world.event][regionAt(rover.x)],
      touchControls()
        ? 'Explore freely or tap Side trail for ' + journey.plan.name + '.'
        : 'Take either road. Your crew keeps the Journal as you travel.',
      3.5
    );
  }
  function recall(boarding = false) {
    requestDeparture(boarding, log, menus, () => leave(boarding));
  }
  function leave(boarding: boolean, afterShow = false) {
    if (survey.pass) survey.endPass(true);
    restore();
    journey.leave();
    ambience?.idle();
    music.reprise();
    visit.mode = 'recall';
    hud.bar.hidden = true;
    messages.clear();
    hud.skip.hidden = false;
    hud.skip.textContent = 'Skip departure';
    boarded = boarding || afterShow;

    if (boarding) {
      const award = homecoming(kit, log, messages, getShipHull(hull).name, still);
      if (award !== undefined) return startShow('board', award);
    }
    kit.save();
    if (!still) {
      if (playback) playback.button.hidden = false;
      if (boarded) sound = flightSound(!rover.spec.lift);
      else audioManager.flight.play('recall');
    }
  }
  function pause() {
    audioManager.setPaused('gameplay', true);
    panel(
      world.title,
      ...pauseOptions(hud, kit, trip.progress === 1, !!survey.pass, restore, takePass, journal, () => recall())
    );
  }
  function render(boost = false, dt = 0) {
    const light = draw(
      time,
      visit.hour,
      still && survey.eventTime < 14 ? 7 : survey.eventTime,
      still ? 2 : survey.scanTime,
      log,
      arrival,
      visit.mode === 'recall',
      boost,
      !!survey.pass,
      hud.idle && visit.mode === 'drive'
    );
    if (visit.mode === 'drive') {
      music.update(dt, light, hud.idle, (!!frontier.kind && !journey.onTrail && !survey.pass) || survey.eventTime < 14);
      ambience?.update(light);
    }
  }
  function update(dt: number) {
    if (done || visit.mode === 'panel') return;
    if (playback?.paused) dt = 0;
    if (!still) time += dt;
    let boost = false;
    if (visit.mode === 'show') {
      const elapsed = show.tick(dt);
      draw(
        time,
        still ? visit.hour : (visit.hour + elapsed * 0.42) % 24,
        still ? 7 : elapsed,
        2,
        log,
        arrival,
        false,
        false,
        !!survey.pass
      );
      if (show.finished) endShow();
      return;
    }
    if (visit.mode === 'landing') {
      const before = arrival;
      arrival = still ? 1 : Math.min(1, arrival + dt / landingSeconds);
      sound?.step(before, arrival);
      if (before < 0.32 && arrival >= 0.32) score();
      title.hidden = arrival > 0.25;
      if (arrival >= 1) land();
    } else if (visit.mode === 'recall') {
      const before = arrival;
      arrival = still ? 0 : Math.max(0, arrival - dt / (boarded ? 9 : 3));
      sound?.step(before, arrival);
      if (before > 0.34 && arrival <= 0.34) audioManager.startMusic('ambient');
      if (arrival <= 0) {
        finish();
        return;
      }
    } else if (visit.mode === 'drive') {
      const input = hud.read();
      boost = input.boost;
      rover.step(
        dt,
        input,
        world.event === 'gravity' &&
          !journey.onTrail &&
          (survey.eventTime < 12 ||
            (trip.progress > 0 && trip.progress < 1 && Math.abs(points[site.station] - rover.x) < 520)),
        weather.activity
      );
      hud.rest(dt, Math.abs(rover.speed) < 1 && !input.lift && !journey.onTrail && !survey.pass);
      survey.drive(dt, visit.hour);
      if (!still) visit.hour = (visit.hour + dt / 15) % 24;
      refresh -= dt;
      if (refresh <= 0) {
        refresh = 0.08;
        dashboard();
      }
    }
    if (visit.mode === 'drive' && messages.quiet && survey.eventTime >= 14 && log.takeCompletion()) {
      startShow('discovery');
      return;
    }
    survey.tick(dt);
    messages.tick(dt);
    render(boost, dt);
  }
  return {
    update,
    destroy: () => {
      window.removeEventListener('pagehide', saveMap);
      kit.save();
      menus.destroy();
      ambience?.destroy();
      destroy();
    },
  };
}
