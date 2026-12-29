import { regions } from '@/config/regions';
import { offsetTo, regionAt } from '@/systems/exploration/survey';
import type { Journey } from '@/systems/exploration/journey';
import { bearing, type Guidance } from '@/systems/exploration/guidance';
import { hours, phase } from '@/systems/exploration/fieldTrip';
import { touchControls } from './panels';
import type { SurveyTools } from '@/systems/exploration/surveyTools';
import type { controls } from './controls';

function caption(element: HTMLElement, value: string) {
  if (element.textContent !== value) element.textContent = value;
}
export function refreshDashboard(
  layer: HTMLElement,
  hud: ReturnType<typeof controls>,
  journey: Journey,
  guide: Guidance,
  hour: number,
  tools: SurveyTools,
  guidance: string
) {
  // The chassis flips before it clears the lower notice area on short screens.
  if (journey.plan.path === 'inversion') layer.toggleAttribute('data-inverted', journey.rover.inverted);
  const { x, world } = journey.rover;
  caption(hud.location, journey.inWonder ? journey.plan.name : regions[world.event][regionAt(x)]);
  const minute = Math.floor(hour * 60);
  caption(
    hud.time,
    hours[phase(hour)] +
      ' ' +
      String(Math.floor(minute / 60)).padStart(2, '0') +
      ':' +
      String(minute % 60).padStart(2, '0')
  );
  caption(hud.scan, guide.hold && touchControls() ? 'Hold here' : guide.label);
  caption(hud.actionKey, guide.hold ? 'Hold E' : 'Tap E');
  const exploring =
    guide.label === 'Guide' &&
    guide.action === 'hint' &&
    guide.distance !== undefined &&
    !tools.tracking &&
    !tools.sweep;
  const trail = tools.trail;
  const route =
    guide.bearing ??
    (trail && !guide.hold ? trail[2] + '  ' + bearing(offsetTo(x, trail[0])) : tools.tracking ? guide.hint : '');
  const prompt = guidance || (exploring ? '' : guide.hint);
  caption(hud.route, route);
  caption(hud.prompt, prompt === route ? '' : prompt);
}
