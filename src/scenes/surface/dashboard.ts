import { surveysFound } from '@/config/expedition';
import { regions } from '@/config/regions';
import { trails } from '@/config/trails';
import { circuit, wonder, wildlife } from '@/config/horizons';
import { forks, heart, refuge, type Journey } from '@/systems/exploration/journey';
import { offsetTo, regionAt, siteName } from '@/systems/exploration/survey';
import type { Rover } from '@/systems/exploration/rover';
import type { controls } from './controls';
import { hours, phase, type FieldTripState } from '@/systems/exploration/fieldTrip';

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
  hour: number,
  trip: FieldTripState,
  journey: Journey
) {
  const { x, world } = rover;
  const trail = trails[world.event];
  caption(hud.location, journey.onTrail ? trail.name : regions[world.event][regionAt(x)]);
  const bearing = (d: number) => (d < 0 ? '◀ ' : '▶ ') + Math.round(Math.abs(d) / 10) + ' m';
  caption(
    hud.time,
    hours[phase(hour)] +
      ' ' +
      String(Math.floor(hour)).padStart(2, '0') +
      ':' +
      String(Math.floor((hour % 1) * 60)).padStart(2, '0')
  );
  function action(label: string, hint: string) {
    caption(hud.scan, label);
    caption(hud.nav, hint);
  }
  if (journey.onTrail) {
    const ahead = heart - x;
    return action(
      'Leave',
      journey.completed
        ? 'Trail restored · Continue to the main route'
        : Math.abs(ahead) < 480
          ? trail.clue
          : trail.name + '  ' + bearing(ahead)
    );
  }
  if (journey.canBoard) return action(rover.spec.lift ? 'Dock' : 'Board', 'Landing lights · Return to orbit');
  if (journey.fork >= 0) return action('Enter', trail.name + ' · Side trail');
  if (journey.guest) return action(mask & (1 << wildlife) ? 'Review' : 'Study', trail.species + ' · In sight');
  if (index < 0) {
    const mouth = forks.find((at) => Math.abs(x - at) < 445);
    if (mouth !== undefined && !(mask & (1 << wonder))) return action('Scan', trail.name + '  ' + bearing(mouth - x));
    if (Math.abs(x - refuge) < 395 && !(mask & (1 << wildlife)))
      return action('Scan', trail.species + '  ' + bearing(refuge - x));
  }
  if (index < 0 && next < 0) {
    if (!(mask & (1 << wonder))) return action('Scan', trail.name + '  ' + bearing(offsetTo(x, forks[0])));
    if (!(mask & (1 << wildlife))) return action('Scan', 'Wildlife  ' + bearing(offsetTo(x, refuge)));
    if (!(mask & (1 << circuit))) return action('Scan', 'Keep going around the world to your landing lights');
    return action('Scan', 'Landing lights  ' + bearing(journey.home));
  }
  const near = index >= 0 && !(mask & (1 << index));
  const n = near ? index : next;
  const tracing = n === 5 && trip.progress < 1;
  const goal = tracing ? trip.x : points[n];
  const hint =
    n < 0
      ? 'All signals found'
      : (tracing ? trip.plan.name : siteName(world, n)) + (near ? '  ·  In range' : '  ' + bearing(offsetTo(x, goal)));
  caption(hud.nav, near && tracing ? trip.clue : hint + '  ·  ' + surveysFound(mask) + ' / 11');

  const review = index >= 0 && index !== 2 && mask & (1 << index);
  caption(hud.scan, index < 0 ? 'Scan' : review ? 'Review' : actions[index]);
}
