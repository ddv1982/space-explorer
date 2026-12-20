import { expeditionFrame } from './expeditionFrame';
import { plates } from './plates';
import { pausedCanvas } from '../shared/pausedCanvas';
import { Landing } from '@/systems/exploration/landing';
import { surfaceFlight } from './flight';
import { openJournal } from './journal';
import { WeatherFront } from '@/systems/exploration/weatherFront';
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
import { arrivalHour, cargo, route, landings, regionAt } from '@/systems/exploration/survey';
import { relabel } from '@/ui/cinematic';
import { h } from '@/ui/dom';
import { controls } from './controls';
import { surfaceScore } from './music';
import { soundscape } from './soundscape';
import { surfaceVista } from './vista';
import { createFieldMenus } from './fieldMenus';
import { Visit, type SurfaceContext } from './visit';
import { syncHud, pauseOptions } from './panels';
import { fieldTrip, nextHour } from '@/systems/exploration/fieldTrip';
import { getPlayerState } from '@/systems/PlayerState';

declare global {
  interface Window {
    spectraSurface?: {
      level: number;
      region: Region;
      widths(): number[];
      descent(progress: number): void;
      place(hour: number, x?: number, tide?: number, storm?: boolean): void;
      pin(hour: number, x?: number): { still: boolean; storm: number };
      expose(
        hour: number,
        seconds: number
      ): Pick<import('./light').Light, 'hour' | 'time' | 'turn' | 'returning' | 'storm'> & { x: number };
      advance(frames: number): { x: number; speed: number; hour: number };
    };
  }
}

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
  const visit = new Visit(arrivalHour(level), screen);
  const points = route(level);
  const snapshot = readAtlas();

  const rover = new Rover(world, cargo(snapshot.book), landings[region]);
  const history = run ? getPlayerState(scene.registry) : undefined;
  const journey = new Journey(rover, visit.hour, history?.ferry);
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
    sweep() {
      survey.sweep(visit.hour);
      frame.invalidate();
    },
    clock() {
      visit.hour = nextHour(visit.hour);
      frame.invalidate();
    },
  };
  const hud = controls(
    layer,
    config.planetName,
    world.vehicle,
    getShipHull(hull).name,
    (active) => journey.charge(active),
    (input) => {
      const action = visit.action(input);
      if (action) actions[action]();
    }
  );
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
  const frontier = new Frontier(world, level, region, snapshot.history[level - 1], history, messages, snapshot);
  const ambience = soundscape(kit, frontier, log.networkCount, messages);
  weather.advance(0);
  const front = new WeatherFront(world, weather);
  function sampleWeather(dt: number) {
    front.step(
      dt,
      rover.x,
      !!(log.journal & flags.station),
      !!(kit.sights.recorded & 2),
      frontier.kind === 'front' ? frontier.strength : 0
    );
    return front.storm;
  }
  sampleWeather(0);
  const draw = surfaceVista({
    scene,
    points,
    hull,
    pose,
    paint: roverPaint(snapshot).colour,
    run,
    front,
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
    { tools: kit, points, trip, log, messages, history, frontier, snapshot },
    {
      setHour: (value) => {
        visit.hour = value;
      },
      wonderStep() {
        if (hud.nav.hidden) note(journey.plan.name, journey.current[2]);
        else messages.clearNote();
        frame.invalidate();
      },
      board: () => recall(true),
      sight: menus.sight,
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
      visit: { hull, tools: kit, mask: log.mask, storm: front.regional },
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
    const guide = survey.guide(visit.hour);
    const notice = messages.guidance(!!guide.bearing || !!guide.hold);
    syncHud(hud, kit, journey.riding || !!notice);
    refreshDashboard(layer, hud, journey, guide, visit.hour, kit, notice);
  }
  function scan() {
    survey.interact(visit.hour);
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
    const area = regions[world.event];
    note(
      area[regionAt(rover.x)],
      region === 1
        ? log.journal & flags.station
          ? world.front.result
          : area[3]
        : region === 2
          ? world.clues[2]
          : journey.plan.arrival,
      5
    );
  }
  function recall(boarding = false) {
    requestDeparture(boarding, log, menus, () => leave(boarding));
  }
  function leave(boarding: boolean) {
    const cut = journey.plan.path === 'inversion' && journey.inWonder;
    menus.close();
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
    panel(world.title, ...pauseOptions(hud, kit, restore, journal, () => recall()));
  }
  const frame = expeditionFrame(
    {
      visit,
      still,
      hud,
      passage,
      survey,
      music,
      ambience,
      weather,
      sampleWeather,
      draw,
      show,
    },
    { dashboard, land, finish, endShow, celebrate: () => startShow('discovery') }
  );
  let update = frame.update;
  if (
    import.meta.env.DEV &&
    window.__SPACE_EXPLORER_BROWSER_HARNESS__ &&
    new URLSearchParams(location.search).has('spectra')
  ) {
    // Keep Phaser presenting while the disposable audit page owns simulation time.
    update = () => {};
    window.spectraSurface = {
      level,
      region,
      widths: () => plates.map((key) => (scene.textures.exists(key) ? scene.textures.get(key).source[0].width : 0)),
      descent(progress) {
        pose.sample(progress);
        title.hidden = progress > 0.25;
        frame.render();
      },
      place(hour, x = landings[region], tide, storm) {
        if (visit.mode === 'landing') land();
        rover.relocate(x);
        visit.hour = hour;
        messages.clear();
        kit.update(0, hour);
        sampleWeather(0);
        if (tide !== undefined) rover.wonder.tide = tide;
        // A storm checkpoint must not leave the next clear shot wet.
        front.wetness = storm ? 0.85 : 0;
        if (storm) front.storm = 0.85;
        redraw();
      },
      pin(hour, x) {
        // The Atlas fly-in advances this shared forecast on real display frames.
        weather.advance(-weather.elapsed);
        Object.assign(front, new WeatherFront(world, weather));
        this.place(hour, x);
        const { storm, wetness } = front;
        this.place(hour, x, undefined, true);
        if (front.storm !== 0.85 || front.wetness !== 0.85) throw Error('Missing storm override');
        this.place(hour, x);
        if (front.storm !== storm || front.wetness !== wetness) throw Error('Storm override leaked');
        return { still, storm };
      },
      expose(hour, seconds) {
        // Seek only the vista, in increasing time order. Running a minute of
        // surveys would move the camera and trigger unrelated discoveries.
        visit.hour = hour;
        kit.update(0, hour);
        dashboard();
        const { time, turn, returning, storm } = draw({
          time: still ? 0 : seconds,
          hour,
          eventTime: survey.eventTime,
          scanTime: survey.scanTime,
          boost: false,
          idle: false,
        });
        return { hour, x: rover.x, time, turn, returning, storm };
      },
      advance(frames) {
        for (let i = 0; i < frames; i++) frame.update(1 / 60);
        if (!frames) frame.render();
        return { x: rover.x, speed: rover.speed, hour: visit.hour };
      },
    };
  }
  return {
    update,
    destroy: () => {
      if (import.meta.env.DEV && update !== frame.update) delete window.spectraSurface;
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
