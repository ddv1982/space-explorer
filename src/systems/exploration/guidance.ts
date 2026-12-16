import type { SurveyTools } from './surveyTools';
import { destination, encounters, prerequisite, title } from './journal';
import { flags, links, site } from '@/config/discoveries';
import { type FieldTripState } from './fieldTrip';
import type { Journey } from './journey';
import type { HiddenPass } from './pass';
import { offsetTo, regionAt, siteName, target } from './survey';

const actions = ['Read', 'Read', 'Relay', 'Collect', 'Collect', 'Trace', 'Open'];
const bearing = (distance: number) => (distance < 0 ? '◀ ' : '▶ ') + Math.round(Math.abs(distance) / 10) + ' m';

export type Guidance = { label: string; hint: string } & (
  | { action: 'site'; index: number }
  | {
      action: 'hint' | 'enter' | 'study' | 'board' | 'leave' | 'exit' | 'listen' | 'pass';
    }
);

// Button, bearing and spoken-style scan response share one priority order.
// Resolve only on a HUD tick or input, including when bearings are hidden.
export function guidance(
  j: Journey,
  points: number[],
  mask: number,
  hour: number,
  trip: FieldTripState,
  pass?: HiddenPass,
  journal = mask,
  tools?: SurveyTools
): Guidance {
  const { rover, plan } = j;
  const { x, world } = rover;
  if (pass)
    return { action: 'exit', label: 'Exit', hint: 'Hidden pass  ' + bearing(pass.remaining(x) * pass.direction) };
  if (j.onTrail) {
    if (j.completed && trip.progress === 1 && j.inRange)
      return { action: 'pass', label: 'Pass', hint: 'Hidden junction · Take the tunnel across the world' };
    if (j.completed) return { action: 'leave', label: 'Leave', hint: 'Trail restored · Continue to the main route' };
    if (j.current[1] === 'sweep' && j.inRange) return { action: 'hint', label: 'Scan', hint: j.current[2] };
    const hint = j.current[2] + '  ' + (j.inRange ? '· In range' : bearing(j.goal - x));
    return j.canListen ? { action: 'listen', label: 'Scan', hint } : { action: 'leave', label: 'Leave', hint };
  }
  if (j.canBoard)
    return { action: 'board', label: rover.spec.lift ? 'Dock' : 'Board', hint: 'Landing lights · Return to orbit' };
  if (j.fork >= 0) {
    if (!j.open(hour, journal))
      return {
        action: 'hint',
        label: 'Scan',
        hint: plan.name + ' · Set the clock to ' + plan.opens + ' to reveal the entrance',
      };
    return { action: 'enter', label: 'Enter', hint: plan.name + ' · Side trail' };
  }
  const animal = offsetTo(x, j.habitat);
  if (Math.abs(animal) < 185) {
    if (tools && !(mask & flags.wildlife) && !tools.friendly)
      return { action: 'hint', label: 'Scan', hint: encounters[plan.encounter] };
    return { action: 'study', label: mask & flags.wildlife ? 'Review' : 'Study', hint: plan.species + ' · In sight' };
  }
  const index = trip.inRange(x)
    ? site.station
    : points.findIndex(
        (at, i) =>
          (i !== site.station || trip.progress === 1) && Math.abs(offsetTo(x, at)) < 155 + rover.kit.Resonance * 14
      );
  if (index >= 0) {
    const review = !!(mask & (1 << index)) && index !== site.relay;
    const hint =
      index === site.station && trip.progress < 1
        ? trip.clue
        : index === site.relay && (mask & links) !== links
          ? 'Two links required · Read both earlier landmarks'
          : siteName(world, index) + ' · In range';
    return { action: 'site', label: review ? 'Review' : actions[index], index, hint };
  }
  if (tools?.pin !== undefined) {
    const id = prerequisite(tools.pin, mask);
    const d = destination(id, j, points, trip);
    const hint =
      id === site.circuit && !j.restarting
        ? 'Circuit · ' + Math.floor(100 * j.circuitProgress) + '% · Keep going in one direction'
        : id === site.homecoming && Math.abs(j.home) < 500
          ? 'Travel more than 50 m away, then return to board'
          : (j.restarting && id === site.circuit ? 'Restart at landing' : title(world, id)) +
            '  ' +
            bearing(offsetTo(x, d));
    return { action: 'hint', label: 'Scan', hint };
  }
  const next = regionAt(x) === 1 && !(mask & flags.station) ? site.station : target(points, x, mask);
  const a = offsetTo(x, plan.forks[0]),
    b = offsetTo(x, plan.forks[1]);
  const fork = Math.abs(a) < Math.abs(b) ? a : b;
  let hint;
  if (!(mask & flags.wonder) && (Math.abs(fork) < 445 || next < 0)) hint = plan.name + '  ' + bearing(fork);
  else if (!(mask & flags.wildlife) && (Math.abs(animal) < 395 || next < 0))
    hint = plan.species + '  ' + bearing(animal);
  else if (next === site.station) hint = trip.plan.name + '  ' + bearing(offsetTo(x, trip.x));
  else if (next >= 0) hint = siteName(world, next) + '  ' + bearing(offsetTo(x, points[next]));
  else
    hint =
      mask & flags.circuit
        ? 'Landing lights  ' + bearing(j.home)
        : 'Keep going around the world to your landing lights';
  return { action: 'hint', label: 'Scan', hint };
}
