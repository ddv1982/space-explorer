import { surveysFound } from '@/config/expedition';
import { discoveryCount } from '@/config/discoveries';
import { regions } from '@/config/regions';
import { regionAt } from '@/systems/exploration/survey';
import type { Journey } from '@/systems/exploration/journey';
import type { Guidance } from '@/systems/exploration/guidance';
import { hours, phase } from '@/systems/exploration/fieldTrip';
import type { controls } from './controls';

function caption(element: HTMLElement, value: string) {
  if (element.textContent !== value) element.textContent = value;
}
export function refreshDashboard(
  hud: ReturnType<typeof controls>,
  journey: Journey,
  guide: Guidance,
  mask: number,
  hour: number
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
  caption(hud.scan, guide.label);
  caption(
    hud.nav,
    guide.hint +
      (guide.hint.length < 40 && !journey.onTrail && guide.action !== 'exit'
        ? '  ·  ' + surveysFound(mask) + ' / ' + discoveryCount
        : '')
  );
}
