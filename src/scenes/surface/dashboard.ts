import { regions } from '@/config/regions';
import { regionAt } from '@/systems/exploration/survey';
import type { Journey } from '@/systems/exploration/journey';
import type { Guidance } from '@/systems/exploration/guidance';
import { hours, phase } from '@/systems/exploration/fieldTrip';
import { touchControls } from './panels';
import type { SurveyTools } from '@/systems/exploration/surveyTools';
import type { controls } from './controls';

function caption(element: HTMLElement, value: string) {
  if (element.textContent !== value) element.textContent = value;
}
export function refreshDashboard(
  hud: ReturnType<typeof controls>,
  journey: Journey,
  guide: Guidance,
  hour: number,
  tools: SurveyTools
) {
  const { x, world } = journey.rover;
  caption(hud.location, journey.onTrail ? journey.plan.name : regions[world.event][regionAt(x)]);
  const minute = Math.floor(hour * 60);
  caption(
    hud.time,
    hours[phase(hour)] +
      ' ' +
      String(Math.floor(minute / 60)).padStart(2, '0') +
      ':' +
      String(minute % 60).padStart(2, '0')
  );
  const visible = (journey.onTrail || journey.atLaunch) && guide.action !== 'exit';
  if (hud.trail.hidden === visible) hud.trail.hidden = !visible;
  if (visible) caption(hud.trailLabel, journey.onTrail ? 'Exit trail' : 'Side trail');
  caption(hud.scan, guide.hold && touchControls() ? 'Hold scan' : guide.label);
  caption(hud.actionKey, guide.hold ? 'Hold E' : 'Tap E');
  const exploring =
    !journey.onTrail &&
    guide.action === 'hint' &&
    guide.distance !== undefined &&
    tools.pin === undefined &&
    tools.sights.tracked === undefined &&
    !tools.sweep;
  caption(hud.nav, exploring ? '' : guide.hint);
}
