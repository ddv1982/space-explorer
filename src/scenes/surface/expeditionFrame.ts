import type { fieldSurvey } from './fieldSurvey';
import type { FlightSession, flightTransitions } from './expeditionFlight';
import type { surfaceVista, VistaFrame } from './vista';
import type { Weather } from './navigation';

// Only driving can advance the survey. A resize can repaint a stopped visit
// without advancing the forecast, triggering a reward or resuming audio.
export function expeditionFrame(
  { visit, still, hud, passage, music, ambience, show }: FlightSession,
  actions: ReturnType<typeof flightTransitions>,
  survey: ReturnType<typeof fieldSurvey>,
  weather: Weather,
  sampleWeather: (dt: number) => number,
  draw: ReturnType<typeof surfaceVista>,
  dashboard: (dt: number) => void
) {
  const view: VistaFrame = { time: 0, hour: 0, eventTime: 0, scanTime: 2, boost: false, idle: false, showing: false };

  function render(dt = 0, boost = false, elapsed?: number) {
    const showing = elapsed !== undefined;
    const event = elapsed ?? survey.eventTime;
    view.hour = still || !showing ? visit.hour : (visit.hour + elapsed * 0.42) % 24;
    view.eventTime = still && (showing || event < 14) ? 7 : event;
    view.scanTime = still || showing ? 2 : survey.scanTime;
    view.boost = boost;
    view.showing = showing;
    view.idle = visit.mode === 'drive' && hud.idle;
    const light = draw(view);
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
      survey.part(dt);
      render(dt, false, show.tick(dt));
      if (show.finished) actions.endShow();
      return;
    }
    if (!still || visit.mode === 'drive') weather.advance(dt * 1000);
    const local = sampleWeather(dt);
    let boost = false;
    if (visit.mode === 'landing') {
      if (passage.step(dt)) actions.land();
    } else if (visit.mode === 'framing') {
      survey.part(dt, true);
    } else if (visit.mode === 'recall') {
      survey.part(dt);
      if (passage.step(dt)) return actions.finish();
    } else if (visit.mode === 'drive') {
      const input = hud.read();
      boost = input.boost;
      const quiet = survey.drive(dt, visit.hour, input, local);
      hud.rest(dt, quiet);
      if (!still) visit.hour = (visit.hour + dt / 15) % 24;
      dashboard(dt);
      if (survey.takeCompletion()) return actions.celebrate();
    }
    survey.tick(dt);
    render(dt, boost);
  }
  return { update, render };
}
