import { surveysFound } from '@/config/expedition';
import { regionAt, regions } from '@/config/regions';
import { siteName } from '@/systems/exploration/survey';
import type { Rover } from '@/systems/exploration/rover';
import type { controls } from './controls';
import { hours, phase } from './instruments';

const actions = ['Read', 'Read', 'Relay', 'Collect', 'Collect', 'Trace', 'Open'];
function caption(element: HTMLElement, value: string) {
  if (element.textContent !== value) element.textContent = value;
}
export function refreshDashboard(
  hud: ReturnType<typeof controls>,
  rover: Rover,
  points: number[],
  index: number,
  next: number,
  mask: number,
  hour: number
) {
  const { x, world } = rover;
  caption(hud.location, regions[world.event][regionAt(x)]);
  const near = index >= 0 && !(mask & (1 << index));
  const n = near ? index : next;
  const hint =
    n < 0
      ? 'All signals found'
      : siteName(world, n) +
        (near
          ? '  ·  In range'
          : '  ' + (points[n] < x ? '◀ ' : '▶ ') + Math.round(Math.abs(x - points[n]) / 10) + ' m');
  caption(hud.nav, hint + '  ·  ' + surveysFound(mask) + ' / ' + points.length);
  const digits = (value: number) => String(Math.floor(value)).padStart(2, '0');
  caption(hud.time, hours[phase(hour)] + ' ' + digits(hour) + ':' + digits((hour % 1) * 60));
  const review = index >= 0 && index !== 2 && mask & (1 << index);
  caption(hud.scan, index < 0 ? 'Scan' : review ? 'Review' : actions[index]);
}
