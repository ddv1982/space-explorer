import { openJournal } from './journal';
import { SurveyTools } from '@/systems/exploration/surveyTools';
import { celebration, finale, missingDay, type AtlasFeature } from './features';
import { radioSetting } from '@/config/story/chapters';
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
import { instrument } from './instruments';
import { sightPanel } from './sightPanel';
import { syncHud, touchControls, pauseOptions, postcard, showPanel } from './panels';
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

  const hud = controls(layer, config.planetName, world.vehicle, getShipHull(hull).name, (action) => {
    if (mode === 'show') {
      if (action === 'skip' || action === 'pause') endShow();
      return;
    }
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
    if (action === 'exitTrail' && journey.onTrail) exitTrail();
    if (action === 'sweep') {
      survey.sweep(hour);
      refresh = 0;
    }
    if (action === 'journal') journal();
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

  type Mode = 'landing' | 'drive' | 'panel' | 'framing' | 'recall' | 'hidden' | 'film' | 'show';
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
  const journey = new Journey(rover, hour);
  const kit = new SurveyTools(journey, snapshot.completed);
  const saveMap = () => kit.save();
  window.addEventListener('pagehide', saveMap);
  const log = fieldLog(scene, level, run, snapshot, kit, journal);
  hud.telemetry.append(log.score);

  if (!still) {
    audioManager.flight.play('descent');
    if (!rover.spec.lift) audioManager.flight.prepare('touchdown');
  }
  audioManager.flight.prepare('recall');
  const messages = notices(layer, hud.note);
  const { note } = messages;
  const trip = fieldTrip(world, points[site.station], !!(log.mask & flags.station));
  const history = run ? getPlayerState(scene.registry) : undefined;
  const ambience = soundscape(kit);
  const draw = surfaceVista(
    scene,
    rover,
    points,
    hull,
    roverPaint(snapshot).colour,
    run,
    destination.weather,
    trip,
    kit,
    world.event === 'dawn'
      ? (history ? (history.fieldwork?.claims ?? []) : snapshot.all).filter((m) => m & network).length
      : 0
  );
  const survey = fieldSurvey(kit, points, trip, log, messages, history, {
    setHour: (value) => {
      hour = value;
    },
    trailStep() {
      if (hud.nav.hidden) note(journey.plan.name, journey.current[2]);
      else messages.clear();
      refresh = 0;
    },
    board: () => recall(true),
    sight(region, complete) {
      messages.clear();
      sightPanel(scene, kit.sights, region, panel, restore, tune, complete);
      if (region === 0) {
        mode = 'framing';
        hud.bar.hidden = true;
        hud.modal.classList.add('field__postcard');
      }
    },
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
  function journal() {
    if (mode !== 'drive' && mode !== 'panel') return;
    if (mode === 'panel') restore();
    hud.clear();
    ambience?.idle();
    mode = 'panel';
    messages.clear();
    kit.save();
    openJournal(layer, {
      level,
      atlas: snapshot,
      visit: { hull, tools: kit, trip, mask: log.mask, storm: destination?.weather.activity ?? 0 },
      close: () => {
        scene.game.resume();
        restore();
        dashboard();
      },
      replay: () => startShow('replay'),
    });
    scene.game.pause();
  }
  let departing = false;
  const show = celebration(scene, layer, level, title, hud, messages);
  function startShow(reason: 'board' | 'discovery' | 'replay', award = '') {
    departing = reason === 'board';
    ambience?.idle();
    mode = 'show';
    show.start(reason === 'replay' ? undefined : snapshot.completed, award);
  }
  function endShow() {
    show.stop();
    if (departing) {
      departing = false;
      leave(false);
    } else restore();
  }
  function dashboard() {
    // The chassis flips before it clears the lower notice area on short screens.
    if (journey.plan.path === 'inversion') layer.toggleAttribute('data-inverted', journey.inside > 0.62);
    syncHud(hud, kit);
    refreshDashboard(hud, journey, survey.guide(hour), hour);
  }
  function takePass() {
    restore();
    survey.takePass();
    dashboard();
  }
  function exitTrail() {
    function returnToRoad() {
      if (mode === 'panel') restore();
      else hud.clear();
      journey.leave();
      dashboard();
      note('Main route', regions[world.event][regionAt(rover.x)], 2);
    }
    if (journey.completed || !journey.stepsDone) return returnToRoad();
    panel(
      'Exit ' + journey.plan.name + '?',
      h('p', {}, 'Leaving now resets your progress on this trail. Your discoveries are safe.'),
      key('Stay on trail', restore, 'ui-btn--primary'),
      key('Return to main route', returnToRoad)
    );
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
    kit.update(0, hour);
    dashboard();
    note(
      regions[world.event][regionAt(rover.x)],
      regionAt(rover.x) === 1 && trip.progress < 1
        ? trip.plan.name + ' · ' + trip.clue
        : touchControls()
          ? 'Tap Journal for clues. Hold the action button to sweep.'
          : 'Tap E for the shown action. Hold E to sweep. J opens the Journal.',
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
    ambience?.idle();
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
      if (log.takeCompletion()) return startShow('board', award);
      if (!still && radioSetting.get() !== 'off') messages.speak('trailBoard');
    }
    kit.save();
    if (!still) audioManager.flight.play('recall');
  }
  function panel(name: string, ...parts: HTMLElement[]) {
    ambience?.idle();
    mode = 'panel';
    showPanel(hud, name, parts);
  }
  function restore() {
    hud.clear();
    hud.wake();
    hud.modal.hidden = true;
    hud.modal.classList.remove('field__postcard');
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
      ...pauseOptions(hud, kit, trip.progress === 1, !!survey.pass, restore, takePass),
      key('Explorer’s Journal', journal),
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
  function tune(complete: () => void, task = world.task) {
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
    panel(task, device, key('Keep exploring', restore));
  }
  function render(boost = false) {
    const light = draw(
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
    if (mode === 'drive') ambience?.update(light);
  }
  function update(dt: number) {
    if (done || mode === 'panel') return;
    if (!still) time += dt;
    let boost = false;
    if (mode === 'show') {
      const elapsed = show.tick(dt);
      draw(
        time,
        still ? hour : (hour + elapsed * 0.42) % 24,
        still ? 7 : elapsed,
        2,
        log.journal,
        arrival,
        false,
        false,
        !!survey.pass
      );
      if (show.finished) endShow();
      return;
    }
    if (mode === 'landing') {
      const before = arrival;
      arrival += still ? 1 : dt / 3.6;
      if (!still && !rover.spec.lift && before < 0.695 && arrival >= 0.695) audioManager.flight.play('touchdown');
      if (arrival >= 1) land();
    } else if (mode === 'recall') {
      arrival -= still ? 1 : dt / (messages.quiet ? 3 : 6);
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
    if (mode === 'drive' && log.takeCompletion()) {
      startShow('discovery');
      return;
    }
    survey.tick(dt);
    messages.tick(dt);
    render(boost);
  }
  return {
    update,
    destroy: () => {
      window.removeEventListener('pagehide', saveMap);
      kit.save();
      ambience?.destroy();
      destroy();
    },
  };
}
