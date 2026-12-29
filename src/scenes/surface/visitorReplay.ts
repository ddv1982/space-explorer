import { readAtlas, roverPaint } from '@/config/atlas';
import { flags, network, site } from '@/config/discoveries';
import { SECTOR_PATHS } from '@/config/flightPaths';
import { getLevelConfig } from '@/config/LevelsConfig';
import { surfaces } from '@/config/surfaces';
import { audioManager } from '@/systems/AudioManager';
import { fieldTrip } from '@/systems/exploration/fieldTrip';
import { Frontier } from '@/systems/exploration/frontier';
import { Journey } from '@/systems/exploration/journey';
import { Landing } from '@/systems/exploration/landing';
import { Rover } from '@/systems/exploration/rover';
import { cargo, route } from '@/systems/exploration/survey';
import { SurveyTools } from '@/systems/exploration/surveyTools';
import { Visitor } from '@/systems/exploration/visitor';
import { WeatherFront } from '@/systems/exploration/weatherFront';
import { forecast } from '@/systems/weather/forecast';
import { filmButtons } from '@/ui/cinematic';
import { surfaceScore } from './music';
import { soundscape } from './soundscape';
import type { SurfaceContext } from './visit';
import { surfaceVista } from './vista';
import type { Wonder } from './wonders/wonder';

/** Reuse the shore, reflections and song without running a survey or advancing any records. */
export function replayVisitor({ scene, layer, level, hull, still, exit }: SurfaceContext, living: Wonder) {
  const index = level - 1;
  const world = surfaces[index];
  const snapshot = readAtlas();
  const mask = snapshot.all[index];
  const points = route(level);
  const hour = 19;
  const rover = new Rover(world, cargo(snapshot.book));
  const pose = new Landing(rover, hull);
  pose.kind = 'parked';
  pose.sample(1);
  rover.relocate(1500);
  const tools = new SurveyTools(new Journey(rover, hour), snapshot.completed);
  const frontier = new Frontier(world, level, 0, snapshot.history[index]);
  const weather = forecast(SECTOR_PATHS[index].weather, 0, level, false);
  weather.advance(0);
  const front = new WeatherFront(world, weather);
  const visitor = new Visitor(level, living.tempo);
  const guest = { current: { visitor, living } };
  const ports = world.event === 'dawn' ? snapshot.all.filter((m) => m & network).length : 0;
  const draw = surfaceVista({
    scene,
    points,
    hull,
    pose,
    paint: roverPaint(snapshot).colour,
    run: false,
    weather,
    front,
    trip: fieldTrip(world, points[site.station], !!(mask & flags.station)),
    frontier,
    tools,
    log: { journal: mask, mask, networkCount: ports },
    guest,
    quiet: () => true,
  });
  audioManager.init();
  const score = surfaceScore(getLevelConfig(level).music.stage, world);
  audioManager.startMusic(score.track);
  audioManager.setMusicIntensity(0.35);
  const ambience = soundscape(tools, frontier, ports, { onAir: false }, guest);
  let age = 0,
    paused = false,
    done = false;
  function finish() {
    if (!done) exit();
    done = true;
  }
  const buttons = filmButtons(layer, 'Return to Atlas', finish, (hold) => {
    paused = hold;
    audioManager.setPaused('gameplay', hold);
  });
  buttons.freeze.classList.replace('crossing__action', 'field__flight-pause');
  buttons.skip.classList.replace('crossing__action', 'field__skip');
  layer.append(buttons.freeze, buttons.skip);
  return {
    update(dt: number) {
      if (done) return;
      if (!paused) age += dt;
      if (age >= living.tempo.descent) return finish();
      visitor.pose('descent', age);
      const light = draw({
        time: still ? 0 : age,
        hour,
        eventTime: 99,
        scanTime: 2,
        boost: false,
        idle: false,
        showing: false,
      });
      if (paused) return;
      score.update(dt, light, true, false);
      ambience?.update(light);
    },
    destroy() {
      buttons.destroy();
      ambience?.destroy();
      if (paused) audioManager.setPaused('gameplay', false);
    },
  };
}
