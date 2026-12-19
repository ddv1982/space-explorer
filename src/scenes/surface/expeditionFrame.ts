import type { controls } from './controls';
import type { surfaceFlight } from './flight';
import type { fieldSurvey } from './fieldSurvey';
import type { celebration } from './celebration';
import type { surfaceScore } from './music';
import type { soundscape } from './soundscape';
import type { surfaceVista, VistaFrame } from './vista';
import type { Visit } from './visit';
import type { Weather } from './navigation';
import type { starlight } from './starlight';

interface Session {
  stars: ReturnType<typeof starlight>;
  visit: Visit;
  still: boolean;
  hud: ReturnType<typeof controls>;
  passage: ReturnType<typeof surfaceFlight>;
  survey: ReturnType<typeof fieldSurvey>;
  music: ReturnType<typeof surfaceScore>;
  ambience: ReturnType<typeof soundscape>;
  weather: Weather;
  draw: ReturnType<typeof surfaceVista>;
  show: ReturnType<typeof celebration>;
}

interface Transitions {
  dashboard(): void;
  land(): void;
  finish(): void;
  endShow(): void;
  celebrate(): void;
}

// Only driving can advance the survey. A resize can repaint a stopped visit
// without advancing the forecast, triggering a reward or resuming audio.
export function expeditionFrame(
  { visit, still, hud, passage, survey, music, ambience, weather, draw, show, stars }: Session,
  actions: Transitions
) {
  const view: VistaFrame = { time: 0, hour: 0, eventTime: 0, scanTime: 2, boost: false, idle: false };
  let refresh = 0;

  function render(dt = 0, boost = false, elapsed?: number) {
    const event = elapsed ?? survey.eventTime;
    view.hour = still || elapsed === undefined ? visit.hour : (visit.hour + elapsed * 0.42) % 24;
    view.eventTime = still && (elapsed !== undefined || event < 14) ? 7 : event;
    view.scanTime = still || elapsed !== undefined ? 2 : survey.scanTime;
    view.boost = boost;
    view.idle = visit.mode === 'drive' && hud.idle;
    const light = draw(view);
    stars.draw(view.hour, view.time, dt);
    if (visit.mode === 'drive') {
      music.update(dt, light, hud.idle, survey.swell);
      ambience?.update(light);
    }
  }

  function update(dt: number) {
    if (visit.stopped) return;
    if (passage.controls?.paused) dt = 0;
    if (!still) view.time += dt;
    if (visit.showing) {
      render(dt, false, show.tick(dt));
      if (show.finished) actions.endShow();
      return;
    }
    let boost = false;
    if (visit.mode === 'landing') {
      if (passage.step(dt)) actions.land();
    } else if (visit.mode === 'recall') {
      if (passage.step(dt)) return actions.finish();
    } else if (visit.mode === 'drive') {
      const input = hud.read();
      boost = input.boost;
      const quiet = survey.drive(dt, visit.hour, input, weather.activity);
      hud.rest(dt, quiet);
      stars.step(dt, visit.hour, quiet);
      if (!still) visit.hour = (visit.hour + dt / 15) % 24;
      refresh -= dt;
      if (refresh <= 0) {
        refresh = 0.08;
        actions.dashboard();
      }
      if (survey.takeCompletion()) return actions.celebrate();
    }
    survey.tick(dt);
    if (!still || visit.mode === 'drive') weather.advance(dt * 1000);
    render(dt, boost);
  }
  return {
    update,
    render,
    invalidate() {
      refresh = 0;
    },
  };
}
