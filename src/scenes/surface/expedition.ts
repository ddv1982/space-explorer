import { expeditionFrame } from './expeditionFrame';
import { flightTransitions } from './expeditionFlight';
import { plates } from './plates';
import { pausedCanvas } from '../shared/pausedCanvas';
import { Landing } from '@/systems/exploration/landing';
import { surfaceFlight } from './flight';
import { WeatherFront } from '@/systems/exploration/weatherFront';
import { Visitor, type Appearance } from '@/systems/exploration/visitor';
import { Frontier } from '@/systems/exploration/frontier';
import { SurveyTools } from '@/systems/exploration/surveyTools';
import { celebration } from './celebration';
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
import { arrivalHour, cargo, route, landings } from '@/systems/exploration/survey';
import { h } from '@/ui/dom';
import { controls } from './controls';
import { surfaceScore } from './music';
import { drawable, type Guest, type Wonder } from './wonders/wonder';
import { soundscape } from './soundscape';
import { surfaceVista } from './vista';
import { createFieldMenus } from './fieldMenus';
import { Visit, type SurfaceContext } from './visit';
import { syncHud, pauseOptions } from './panels';
import { fieldTrip, nextHour } from '@/systems/exploration/fieldTrip';
import { getPlayerState } from '@/systems/PlayerState';

export { replayVisitor } from './visitorReplay';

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
      visit(kind: Appearance, age: number): void;
      advance(frames: number): { x: number; speed: number; hour: number };
    };
  }
}

export function expedition(
  context: SurfaceContext & {
    run: boolean;
    region: Region;
    weather: Weather;
    wonder: Promise<Wonder | undefined>;
    signal: AbortSignal;
  }
) {
  const { scene, layer, level, hull, still, run, region, weather } = context;
  const { gl } = scene.renderer as Phaser.Renderer.WebGL.WebGLRenderer;
  const world = surfaces[level - 1];
  const { planetName, music: score } = getLevelConfig(level);
  const ship = getShipHull(hull).name;
  const screen = pausedCanvas(scene, () => {
    if (visit.stopped) redraw();
  });
  const visit = new Visit(arrivalHour(level), screen);
  const points = route(level);
  const snapshot = readAtlas();

  const rover = new Rover(world, cargo(snapshot.book), landings[region]);
  const history = run ? getPlayerState(scene.registry) : undefined;
  const journey = new Journey(rover, visit.hour, history?.ferry);
  const hud = controls(
    layer,
    planetName,
    world.vehicle,
    ship,
    (active) => journey.charge(active),
    (input) => {
      const action = visit.action(input);
      if (action) actions[action]();
    }
  );
  const regionName = regions[world.event][region];
  const title = h('div', { className: 'field__title' }, h('small', {}, planetName), h('h1', {}, regionName));
  layer.append(title);

  const music = surfaceScore(score.stage, world);
  audioManager.init();
  if (!still) audioManager.startMusic('ambient');

  hud.bar.hidden = true;
  const kit = new SurveyTools(journey, snapshot.completed);
  const saveMap = () => kit.save();
  window.addEventListener('pagehide', saveMap);
  const { score: counter, log } = fieldLog(scene.registry, run, snapshot, kit, () => menus.journal());
  hud.telemetry.append(counter);

  const pose = new Landing(rover, hull);
  const passage = surfaceFlight(screen, layer, title, pose, still, () => {
    audioManager.startMusic(music.track);
    audioManager.setMusicIntensity(0.35);
  });
  const messages = notices(layer, hud.note);
  const trip = fieldTrip(world, points[site.station], !!(log.mask & flags.station));
  const frontier = new Frontier(world, level, region, snapshot.history[level - 1], history, messages, snapshot);
  const guest: Guest = {};
  void context.wonder.then((living) => {
    if (!context.signal.aborted && living && drawable(gl, living))
      guest.current = { living, visitor: new Visitor(level, living.tempo) };
  });
  const ambience = soundscape(kit, frontier, log.networkCount, messages, guest);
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
    guest,
    quiet: () => messages.quiet && !journey.riding,
  });
  function redraw() {
    frame.render();
    dashboard();
  }
  const field = { tools: kit, points, trip, log, messages, history, frontier, snapshot, guest };
  const menus = createFieldMenus(context, hud, visit, field, front, {
    idle: ambience?.idle,
    redraw,
    dashboard,
    replay: () => flight.celebrate(log.takeCompletion() ? 'discovery' : 'replay'),
  });
  let refresh = 0;
  const survey = fieldSurvey(field, {
    setHour(value) {
      visit.hour = value;
    },
    wonderStep() {
      if (hud.nav.hidden) messages.note(journey.plan.name, journey.current[2]);
      else messages.clearNote();
      refresh = 0;
    },
    board: () => flight.recall(true),
    sight: menus.sight,
  });
  function dashboard(dt?: number) {
    // Explicit redraws must not postpone the next driving update.
    if (dt !== undefined) {
      refresh -= dt;
      if (refresh > 0) return;
      refresh = 0.08;
    }
    const guide = survey.guide(visit.hour);
    const notice = messages.guidance(!!guide.bearing || !!guide.hold);
    const call = !notice && !guide.hold && !guide.bearing && survey.contact();
    if (call) guide.bearing = call;
    const live = call ? 'polite' : 'off';
    if (hud.route.ariaLive !== live) hud.route.ariaLive = live;
    syncHud(hud, kit, journey.riding || !!notice || !!call || !!kit.trail);
    refreshDashboard(layer, hud, journey, guide, visit.hour, kit, notice);
  }

  const show = celebration(scene, layer, level, title, hud, messages);
  const session = { visit, still, hud, passage, music, ambience, show };
  const flight = flightTransitions(context, session, field, menus, title, ship, dashboard);
  const frame = expeditionFrame(session, flight, survey, weather, sampleWeather, draw, dashboard);
  const { restore, journal } = menus;
  const actions = {
    ...flight,
    toggleFlight: () => passage.controls?.button.click(),
    restore,
    journal,
    photo: () => menus.photo(planetName),
    pause() {
      audioManager.setPaused('gameplay', true);
      menus.panel(world.title, ...pauseOptions(hud, kit, restore, journal, () => flight.recall()));
    },
    scan() {
      survey.interact(visit.hour);
      refresh = 0;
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
        if (visit.mode === 'landing') flight.land();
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
          showing: false,
        });
        return { hour, x: rover.x, time, turn, returning, storm };
      },
      visit(kind, age) {
        guest.current?.visitor.pose(kind, age);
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
      menus.destroy();
      screen.destroy();
      ambience?.destroy();
      passage.destroy();
      hud.destroy();
      audioManager.setPaused('gameplay', false);
    },
  };
}
