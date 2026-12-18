import { hints } from '@/config/fieldGuide';
import { expeditionFrame } from './expeditionFrame';
import { pausedCanvas } from '../shared/pausedCanvas';
import { Landing } from '@/systems/exploration/landing';
import { surfaceFlight } from './flight';
import { openJournal } from './journal';
import { Frontier } from '@/systems/exploration/frontier';
import { SurveyTools } from '@/systems/exploration/surveyTools';
import { celebration } from './celebration';
import { homecoming, requestDeparture } from './departure';
import { flags, site } from '@/config/discoveries';
import { fieldSurvey } from './fieldSurvey';
import { notices } from './notices';
import { Journey } from '@/systems/exploration/journey';
import { refreshDashboard } from './dashboard';
import { readAtlas, roverPaint } from '@/config/atlas';
import { getLevelConfig } from '@/config/LevelsConfig';
import { getShipHull } from '@/config/shipHulls';
import { surfaces } from '@/config/surfaces';
import { audioManager } from '@/systems/AudioManager';
import { regions, type Region } from '@/config/regions';
import { fieldLog } from './fieldLog';
import type { Weather } from './navigation';
import { Rover } from '@/systems/exploration/rover';
import { cargo, route, landings, regionAt } from '@/systems/exploration/survey';
import { relabel } from '@/ui/cinematic';
import { h } from '@/ui/dom';
import { key } from './key';
import { controls } from './controls';
import { surfaceScore } from './music';
import { soundscape } from './soundscape';
import { surfaceVista } from './vista';
import { createFieldMenus } from './fieldMenus';
import { Visit, type SurfaceContext } from './visit';
import { syncHud, touchControls, pauseOptions } from './panels';
import { fieldTrip, nextHour } from '@/systems/exploration/fieldTrip';
import { getPlayerState } from '@/systems/PlayerState';

export function expedition({
  scene,
  layer,
  level,
  hull,
  still,
  exit,
  run,
  region,
  weather,
}: SurfaceContext & {
  run: boolean;
  region: Region;
  weather: Weather;
}) {
  const world = surfaces[level - 1];
  const config = getLevelConfig(level);
  const screen = pausedCanvas(scene, () => {
    if (visit.stopped) redraw();
  });
  const visit = new Visit(10 + (level % 5), screen);
  const actions = {
    toggleFlight: () => passage.controls?.button.click(),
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
      frame.invalidate();
    },
    clock() {
      visit.hour = nextHour(visit.hour);
      frame.invalidate();
    },
  };
  const hud = controls(layer, config.planetName, world.vehicle, getShipHull(hull).name, (input) => {
    const action = visit.action(input);
    if (action) actions[action]();
  });
  const title = h(
    'div',
    { className: 'field__title' },
    h('small', {}, config.planetName),
    h('h1', {}, regions[world.event][region])
  );
  layer.append(title);

  const music = surfaceScore(config.music.stage, world);
  audioManager.init();
  function score() {
    audioManager.startMusic(music.track);
    audioManager.setMusicIntensity(0.35);
  }
  if (!still) audioManager.startMusic('ambient');

  hud.bar.hidden = true;
  function finish() {
    if (!visit.finish()) return;
    passage.stop();
    exit();
  }
  const points = route(level);
  const snapshot = readAtlas();

  const rover = new Rover(world, cargo(snapshot.book), landings[region]);
  const journey = new Journey(rover, visit.hour);
  const kit = new SurveyTools(journey, snapshot.completed);
  const saveMap = () => kit.save();
  window.addEventListener('pagehide', saveMap);
  const { score: counter, log } = fieldLog(scene.registry, run, snapshot, kit, journal);
  hud.telemetry.append(counter);

  const pose = new Landing(rover, hull);
  const passage = surfaceFlight(screen, layer, title, pose, still, score);
  const messages = notices(layer, hud.note);
  const { note } = messages;
  const trip = fieldTrip(world, points[site.station], !!(log.mask & flags.station));
  const history = run ? getPlayerState(scene.registry) : undefined;
  const frontier = new Frontier(world, level, region, snapshot.history[level - 1], history);
  const ambience = soundscape(kit, frontier);
  weather.advance(0);
  const draw = surfaceVista({
    scene,
    points,
    hull,
    pose,
    paint: roverPaint(snapshot).colour,
    run,
    weather: still ? { ...weather } : weather,
    trip,
    frontier,
    tools: kit,
    log,
  });
  function redraw() {
    frame.render();
    dashboard();
  }
  const menus = createFieldMenus(scene, layer, hud, visit, kit, {
    idle: () => ambience?.idle(),
    clearNotice: messages.clear,
    redraw,
  });
  const { panel, restore } = menus;
  const survey = fieldSurvey(
    { tools: kit, points, trip, log, messages, history, frontier },
    {
      setHour: (value) => {
        visit.hour = value;
      },
      trailStep() {
        if (hud.nav.hidden) note(journey.plan.name, journey.current[2]);
        else messages.clearNote();
        frame.invalidate();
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
        frame.invalidate();
      },
    }
  );
  let closeJournal: (() => void) | undefined;
  function journal() {
    if (visit.mode !== 'drive' && visit.mode !== 'panel') return;
    if (visit.mode === 'panel') menus.close();
    hud.clear();
    menus.suspend();
    messages.clear();
    kit.save();
    closeJournal = openJournal(layer, {
      level,
      atlas: snapshot,
      visit: { hull, tools: kit, mask: log.mask, storm: weather.activity },
      close: () => {
        closeJournal = undefined;
        restore();
        dashboard();
      },
      replay: () => startShow(log.takeCompletion() ? 'discovery' : 'replay'),
    });
  }
  const show = celebration(scene, layer, level, title, hud, messages);
  function startShow(reason: 'board' | 'discovery' | 'replay', award = '') {
    ambience?.idle();
    music.reprise();
    visit.celebrate(reason === 'board');
    show.start(reason === 'replay' ? undefined : snapshot.completed, award);
  }
  function endShow() {
    show.stop();
    if (visit.endShow()) depart(true, false);
    else menus.close();
  }
  function dashboard() {
    syncHud(hud, kit, !!messages.guidance);
    refreshDashboard(layer, hud, journey, survey.guide(visit.hour), visit.hour, kit, messages.guidance);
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
    frame.invalidate();
  }
  function land() {
    passage.park();
    hud.clear();
    log.arrive();
    title.hidden = hud.skip.hidden = true;
    hud.bar.hidden = false;
    visit.drive();
    kit.update(0, visit.hour);
    dashboard();
    note(
      regions[world.event][regionAt(rover.x)],
      touchControls() ? 'Explore freely or tap Side trail for ' + journey.plan.name + '.' : hints.arrival,
      3.5
    );
  }
  function recall(boarding = false) {
    requestDeparture(boarding, log, menus, () => leave(boarding));
  }
  function leave(boarding: boolean) {
    const cut = !!survey.pass || journey.onTrail;
    if (survey.pass) survey.endPass(true);
    menus.close();
    journey.leave();
    ambience?.idle();
    music.reprise();
    messages.clear();
    if (cut) rover.relocate(rover.x);

    if (boarding) {
      const award = homecoming(kit, log, messages, getShipHull(hull).name, still);
      if (award !== undefined) return startShow('board', award);
    }
    visit.depart();
    depart(boarding, cut);
  }
  function depart(boarding: boolean, cut: boolean) {
    hud.bar.hidden = true;
    hud.skip.hidden = false;
    relabel(hud.skip, 'Skip departure');
    kit.save();
    passage.depart(boarding, cut);
  }
  function pause() {
    audioManager.setPaused('gameplay', true);
    panel(
      world.title,
      ...pauseOptions(hud, kit, trip.progress === 1, !!survey.pass, restore, takePass, journal, () => recall())
    );
  }
  const frame = expeditionFrame(
    { visit, still, hud, passage, survey, music, ambience, weather, draw, show },
    { dashboard, land, finish, endShow, celebrate: () => startShow('discovery') }
  );
  return {
    update: frame.update,
    destroy: () => {
      window.removeEventListener('pagehide', saveMap);
      kit.save();
      closeJournal?.();
      screen.destroy();
      ambience?.destroy();
      passage.destroy();
      hud.destroy();
      audioManager.setPaused('gameplay', false);
    },
  };
}
