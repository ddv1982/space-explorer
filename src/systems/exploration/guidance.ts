import type { Rover } from './rover';
import type { SurveyTools } from './surveyTools';
import { navigate, encounters, title } from './journal';
import { flags, links, site, journalGoals, type Site } from '@/config/discoveries';
import { hours, hourForPhase, type FieldTripState } from './fieldTrip';
import type { Journey } from './journey';
import type { HiddenPass } from './pass';
import { offsetTo, regionAt, siteName, target } from './survey';

export const roadside: readonly number[] = [site.first, site.second, site.sampleA, site.sampleB];

// Stops use the same reach as the action prompt. Mineral deposits require contact.
export function automaticDiscovery(rover: Rover, points: number[], mask: number) {
  for (const index of roadside) {
    if (mask & (1 << index)) continue;
    const distance = Math.abs(offsetTo(rover.x, points[index]));
    if (index < site.relay ? Math.abs(rover.speed) <= 20 && distance < rover.scanRange : distance <= 68) return index;
  }
}

const actions = ['Read', 'Read', 'Relay', 'Collect', 'Collect', 'Trace', 'Open'];
const bearing = (distance: number) => (distance < 0 ? '◀ ' : '▶ ') + Math.round(Math.abs(distance) / 10) + ' m';

export type Guidance = { label: string; hold?: boolean; hint: string; distance?: number; guideDistance?: number } & (
  | NonNullable<ReturnType<SurveyTools['sights']['cue']>>
  | { action: 'clock'; hour: number }
  | { action: 'site'; index: number }
  | {
      action: 'hint' | 'enter' | 'study' | 'board' | 'exit' | 'listen' | 'pass';
    }
);

// Button, bearing and spoken-style scan response share one priority order.
// Resolve only on a HUD tick or input, including when bearings are hidden.
interface GuideContext {
  journey: Journey;
  points: number[];
  mask: number;
  trip: FieldTripState;
  hour: number;
  pass?: HiddenPass;
  journal?: number;
  sweeping?: boolean;
  tools?: SurveyTools;
}
export function guidance({
  journey: j,
  points,
  mask,
  hour,
  trip,
  pass,
  journal = mask,
  sweeping = false,
  tools,
}: GuideContext): Guidance {
  const { rover, plan } = j;
  const { x, world } = rover;
  if (pass)
    return { action: 'exit', label: 'Exit', hint: 'Hidden pass  ' + bearing(pass.remaining(x) * pass.direction) };
  if (j.onTrail) {
    if (j.completed && trip.progress === 1 && j.inRange)
      return { action: 'pass', label: 'Pass', hint: 'Hidden junction · Take the tunnel across the world' };
    if (j.completed)
      return { action: 'exit', label: 'Rejoin', hint: 'Trail complete · Rejoin the road here or continue to the gate' };
    const step = j.stepsDone + 1 + '/' + plan.steps.length + ' · ';
    return {
      action: j.canListen ? 'listen' : 'hint',
      label: j.canListen ? 'Answer' : 'Scan',
      hold: j.current[1] === 'sweep' && j.inRange,
      hint: step + j.current[2] + '  ' + (j.inRange ? '· In range' : bearing(j.goal - x)),
      distance: j.goal - x,
    };
  }
  if (j.canBoard)
    return { action: 'board', label: rover.spec.lift ? 'Dock' : 'Board', hint: 'Landing site · Return to orbit' };
  const entrance = j.fork;
  if (entrance >= 0) {
    if (!j.open(hour, journal)) {
      const index = hours.findIndex((time) => time.toLowerCase() === plan.opens);
      return {
        action: 'clock',
        hour: hourForPhase(index),
        label: 'Set ' + plan.opens,
        hint: plan.name + ' · Trail opens at ' + plan.opens,
      };
    }
    return { action: 'enter', label: 'Enter trail', hint: 'Side trail · ' + plan.name + (entrance ? ' ◀' : ' ▶') };
  }
  const animal = offsetTo(x, j.habitat);
  if (Math.abs(animal) < 185 && !(sweeping && mask & flags.wildlife)) {
    if (tools && !(mask & flags.wildlife) && !tools.friendly)
      return { action: 'hint', label: 'Scan', hint: encounters[plan.encounter] };
    return { action: 'study', label: mask & flags.wildlife ? 'Review' : 'Study', hint: plan.species + ' · In sight' };
  }
  const index = trip.inRange(x)
    ? site.station
    : points.findIndex(
        (at, i) => (i !== site.station || trip.progress === 1) && Math.abs(offsetTo(x, at)) < rover.scanRange
      );
  if (index >= 0) {
    const review = !!(mask & (1 << index)) && index !== site.relay;
    const hint =
      index === site.station && trip.progress < 1
        ? trip.clue
        : index === site.relay && (mask & links) !== links
          ? 'Two links required · Read both earlier landmarks'
          : siteName(world, index) +
            (review
              ? ' · Logged'
              : index < site.relay
                ? ' · Stop here to read'
                : index === site.sampleA || index === site.sampleB
                  ? ' · Drive through to collect'
                  : ' · In range');
    return { action: 'site', label: review ? 'Review' : actions[index], index, hint };
  }

  const sight = tools?.sights.cue(x, hour);
  if (sight) return sight;
  if (tools && tools.sights.tracked !== undefined) {
    const [at, , name] = tools.sights.places[tools.sights.tracked];
    const distance = offsetTo(x, at);
    return {
      action: 'hint',
      label: 'Scan',
      hint: name + '  ' + bearing(distance),
      distance,
      guideDistance: journal & flags.wildlife ? distance : 0,
    };
  }

  const next = regionAt(x) === 1 && !(mask & flags.station) ? site.station : target(points, x, mask);
  const fork = Math.min(Math.abs(offsetTo(x, plan.forks[0])), Math.abs(offsetTo(x, plan.forks[1])));
  const entry =
    tools?.pin ??
    (!(mask & flags.wonder) && (fork < 445 || next < 0)
      ? site.wonder
      : !(mask & flags.wildlife) && (Math.abs(animal) < 395 || next < 0)
        ? site.wildlife
        : next >= 0
          ? (next as Site)
          : mask & flags.circuit
            ? site.homecoming
            : site.circuit);
  const { id, distance, region, landing } = navigate(entry, { world, journey: j, points, mask, trip });
  if (id === site.homecoming && mask & flags.homecoming)
    return { action: 'hint', label: 'Scan', hint: 'Landing site  ' + bearing(distance), distance };
  const precise =
    landing ||
    !tools ||
    tools.pin !== undefined ||
    tools.completed >= journalGoals.navigation ||
    Math.abs(distance) <= tools.range * (tools.sweep ? 1 : 0.45);
  const hint =
    id === site.circuit && !j.restarting
      ? 'Circuit · ' + Math.floor(100 * j.circuitProgress) + '% · Keep going in one direction'
      : id === site.homecoming && !j.departed
        ? 'Travel more than 50 m away, then return to ' + (rover.spec.lift ? 'dock' : 'board')
        : (j.restarting && id === site.circuit ? 'Restart at landing' : title(world, id)) +
          '  ' +
          (precise ? bearing(distance) : (distance < 0 ? '◀ ' : '▶ ') + region);
  // A studied species can lead a sweep toward the same destination as
  // the bearing. Circuit and boarding advice are not directions to follow.
  const guideDistance = !landing && (journal & flags.wildlife) !== 0 ? distance : 0;
  return { action: 'hint', label: 'Scan', hint, distance, guideDistance };
}
