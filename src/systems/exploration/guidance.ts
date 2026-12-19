import type { SurveyTools } from './surveyTools';
import { hints, encounters } from '@/config/fieldGuide';
import { navigate, title } from './journal';
import { flags, site, journalGoals, type Site } from '@/config/discoveries';
import type { FieldTripState } from './fieldTrip';
import type { Journey } from './journey';
import { offsetTo, target } from './survey';

// The main road is continuous. Only a mineral seam requires contact.
const invitation = 430;
export function automaticDiscovery(journey: Journey, points: number[], mask: number, hour: number) {
  const { rover } = journey;
  for (let i = 0; i < points.length; i++) {
    if (i === site.station || mask & (1 << i)) continue;
    const distance = Math.abs(offsetTo(rover.x, points[i]));
    if (i === site.secret) {
      // An active echo owns this record until it finishes or the pilot cancels.
      if (journey.riding) continue;
      if (distance < invitation && journey.reveals(hour)) return i;
      if (!rover.listening) continue;
    }
    if (distance <= (i === site.sampleA || i === site.sampleB ? 68 : rover.scanRange)) return i;
  }
}

const bearing = (distance: number) => (distance < 0 ? '◀ ' : '▶ ') + Math.round(Math.abs(distance) / 10) + ' m';

export type Guidance = { label: string; hold?: boolean; hint: string; distance?: number; guideDistance?: number } & (
  | NonNullable<ReturnType<SurveyTools['sights']['cue']>>
  | {
      action: 'echo' | 'hint' | 'study' | 'board' | 'exit' | 'listen' | 'pass';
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
  journal = mask,
  sweeping = false,
  tools,
}: GuideContext): Guidance {
  const { rover, plan } = j;
  const { x, world, pass } = rover;
  if (pass)
    return { action: 'exit', label: 'Exit', hint: 'Hidden pass  ' + bearing(pass.remaining(x) * pass.direction) };
  if (!sweeping && j.riding) return { action: 'echo', label: 'End echo', hint: j.echoHint };
  if (j.canBoard) return { action: 'board', label: rover.spec.lift ? 'Dock' : 'Board', hint: hints.dock };
  const animal = offsetTo(x, j.habitat);
  if (Math.abs(animal) < 185 && !(sweeping && mask & flags.wildlife)) {
    if (tools && !(mask & flags.wildlife) && !tools.friendly)
      return { action: 'hint', label: 'Scan', hint: encounters[plan.encounter] };
    return { action: 'study', label: 'Review', hint: plan.species + ' · In sight' };
  }
  if (trip.progress === 1 && Math.abs(trip.x - x) < rover.scanRange)
    return { action: 'pass', label: 'Pass', hint: trip.plan.name + ' · Take the hidden pass' };
  const sight = tools?.sights.cue(x, hour);
  if (sight) return sight;
  // A missed first cue fades behind a passing pilot. A pin or a started
  // sequence keeps the next step visible, including intentional reversals.
  const exploring = !(mask & flags.wonder) && tools?.pin === undefined && tools?.sights.tracked === undefined;
  const invited = exploring && (j.stepsDone > 0 || j.inRange || (j.goal - x) * rover.direction > 0);
  if (j.inWonder && !j.completed && !j.riding && (tools?.pin === site.wonder || invited)) {
    return {
      action: j.canListen ? 'listen' : 'hint',
      label: j.canListen ? 'Answer' : 'Scan',
      hold: j.current[1] === 'sweep' && j.inRange,
      hint:
        j.stepsDone +
        1 +
        '/' +
        plan.steps.length +
        ' · ' +
        (j.current[1] === 'drift' && Math.abs(j.goal - x) > 245 ? 'Follow the wake to the light.' : j.current[2]) +
        '  ' +
        (j.inRange ? '· In range' : bearing(j.goal - x)),
      distance: j.goal - x,
    };
  }
  for (const id of [site.station, site.secret]) {
    if (!(mask & (1 << id)) && Math.abs(offsetTo(x, points[id])) < invitation)
      return {
        action: 'hint',
        label: 'Guide',
        hint: title(world, id) + (id === site.secret ? ' · ' + plan.reveal[1] : hints.coast),
      };
  }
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

  const next = target(points, x, mask);
  const entry =
    tools?.pin ??
    (!(mask & flags.wonder) && (Math.abs(offsetTo(x, j.goal)) < 445 || next < 0)
      ? site.wonder
      : !(mask & flags.wildlife) && (Math.abs(animal) < 395 || next < 0)
        ? site.wildlife
        : next >= 0
          ? (next as Site)
          : mask & flags.circuit
            ? site.homecoming
            : site.circuit);
  const { id, distance, region, landing } = navigate(entry, { world, journey: j, points, mask });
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
        ? hints.depart + (rover.spec.lift ? 'dock' : 'board')
        : (j.restarting && id === site.circuit ? hints.restartLap : title(world, id)) +
          '  ' +
          (precise ? bearing(distance) : (distance < 0 ? '◀ ' : '▶ ') + region);
  // A studied species can lead a sweep toward the same destination as
  // the bearing. Circuit and boarding advice are not directions to follow.
  const guideDistance = !landing && (journal & flags.wildlife) !== 0 ? distance : 0;
  // The echo is an alternative way to hear the secret. Preserve its
  // physical bearing for pilots who prefer to follow their animal guide.
  if (
    j.atLaunch &&
    !(mask & flags.secret) &&
    tools &&
    (tools.pin === undefined || tools.pin === site.secret) &&
    !sweeping
  )
    return {
      action: 'echo',
      label: 'Ride echo',
      hint: tools.pin === site.secret ? hint : hints.ride,
      distance,
      guideDistance,
    };
  return { action: 'hint', label: 'Guide', hint, distance, guideDistance };
}
