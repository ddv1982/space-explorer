import { surveysFound } from '@/config/expedition';
import { flags, links, site, journalGoals, type Site } from '@/config/discoveries';
import { trails } from '@/config/trails';
import { regions } from '@/config/regions';
import { trips } from '@/config/fieldTrips';
import { minerals, type Surface } from '@/config/surfaces';
import { offsetTo, siteName, regionAt } from './survey';
import type { Journey } from './journey';
import type { FieldTripState } from './fieldTrip';

export const groups = [
  { name: 'Landmarks & resources', items: [site.first, site.second, site.relay, site.sampleA, site.sampleB] },
  { name: 'Wonders & secrets', items: [site.station, site.secret, site.wonder, site.wildlife] },
  { name: 'Achievements', items: [site.circuit, site.homecoming] },
] as const;
export const milestones = [
  [journalGoals.explorer, 'Explorer rover paint'],
  [journalGoals.scanner, 'Long-range scanner'],
  [journalGoals.recording, 'Kestrel recording'],
  [journalGoals.dawn, 'Dawn ship paint'],
  [journalGoals.navigation, 'Ancient guidance · reveal the terrain'],
  [journalGoals.coordinates, 'Solenne coordinates'],
  [journalGoals.oriole, 'Oriole · The missing day'],
] as const;

export function title(world: Surface, id: Site) {
  const plan = trails[world.event];
  switch (id) {
    case site.station:
      return trips[world.event].name;
    case site.wonder:
      return plan.name;
    case site.wildlife:
      return plan.species;
    case site.circuit:
      return 'Full circuit';
    case site.homecoming:
      return 'Homecoming';
    default:
      return siteName(world, id);
  }
}

export function studyNote(world: Surface) {
  return trails[world.event].behaviour + ' Hold Scan on the road to call a guide.';
}

function entryText(world: Surface, id: Site, mask: number) {
  const plan = trails[world.event],
    region = regions[world.event],
    trip = trips[world.event];
  const done = mask & (1 << id);
  switch (id) {
    case site.first:
    case site.second:
      return done
        ? world.log[id]
        : 'Read the signal in ' + region[id] + '. Look for light around the base of the structure.';
    case site.relay:
      return done
        ? world.log[2]
        : (mask & links) === links
          ? 'Tune the relay in ' + region[2] + '. Repeat the pattern at your own pace.'
          : 'Read ' + world.names[0] + ' and ' + world.names[1] + ' before tuning this relay.';
    case site.sampleA:
    case site.sampleB:
      return done
        ? minerals[world.samples[id - site.sampleA]]
        : 'Hold Scan to see veins in the rock. ' +
            (id === site.sampleA
              ? 'Travel west from the first landing.'
              : 'Search east of the first landing on the main road. Leave any side trail first.');
    case site.station:
      return done ? trip.result : region[1] + ' · Trace all three signals. ' + trip.steps[0][2];
    case site.secret:
      return done ? region[5] : plan.secret + ' Search past the remote landing or take the restored station’s pass.';
    case site.wonder:
      return done
        ? plan.memory
        : 'Enter between the twin lamps' + (plan.opens ? ' at ' + plan.opens : '') + '. ' + plan.steps[0][2];
    case site.wildlife:
      return done ? studyNote(world) : plan.behaviour + ' ' + encounters[plan.encounter];
    case site.circuit:
      return done
        ? 'A complete route around the world.'
        : 'Circle the planet in either direction in one visit. A pass skips part of the road. Cross your landing to start a fresh lap after a shortcut.';
    case site.homecoming:
      return done
        ? 'You returned to the landing site under your own power.'
        : 'Travel over 50 m away, then return to your landing site and choose ' +
            (world.vehicle === 'Nomad' || world.vehicle === 'Atlas' ? 'Board' : 'Dock') +
            '. Recall skips this achievement.';
  }
}

export const encounters = {
  curious: 'Stop and let the flock come to you.',
  timid: 'Brake and give the flock a moment to settle.',
  musical: 'Hold Scan to sing back to the flock.',
  playful: 'Match their dash with a short boost.',
  protective: 'Stop beside the young and wait for the parent.',
  nocturnal: 'Change the clock to night to see them.',
  migratory: 'Follow the flock without boosting.',
  ancient: 'Hold Scan to answer their call.',
};

interface RouteContext {
  world: Surface;
  points: number[];
  mask: number;
  journey?: Journey;
  trip?: FieldTripState;
}

// Markers describe places. Navigation can lead to a prerequisite or a moving signal instead.
export function markerAt(x: number, { world, points, journey }: RouteContext) {
  const plan = trails[world.event];
  const places = [...points, ...plan.forks, journey?.habitat ?? plan.habitat, journey?.rover.landing ?? 0];
  const index = places.reduce(
    (best, at, i) => (Math.abs(offsetTo(x, at)) < Math.abs(offsetTo(x, places[best])) ? i : best),
    0
  );
  return index < points.length
    ? (index as Site)
    : index < points.length + 2
      ? site.wonder
      : index === points.length + 2
        ? site.wildlife
        : site.homecoming;
}

export function navigate(entry: Site, { world, points, mask, journey: j, trip }: RouteContext) {
  const id = entry === site.relay && (mask & links) !== links ? (mask & flags.first ? site.second : site.first) : entry;
  const plan = trails[world.event],
    from = j?.rover.x ?? 0;
  let at = points[id] ?? j?.rover.landing ?? 0;
  if (id === site.wildlife) at = j?.habitat ?? plan.habitat;
  if (id === site.wonder) {
    const [a, b] = plan.forks;
    at = j?.onTrail ? j.goal : Math.abs(offsetTo(from, a)) <= Math.abs(offsetTo(from, b)) ? a : b;
  }
  if (id === site.station && trip) at = trip.x;
  const landing = id === site.circuit || id === site.homecoming;
  const region = regions[world.event][regionAt(at)];
  return { id, at, distance: offsetTo(from, at), region, landing };
}

export function clue(id: Site, ctx: RouteContext) {
  const { journey: j, trip } = ctx;
  if (id === site.station && trip && trip.progress < 1) return trip.clue;
  if (id === site.wonder && j?.onTrail && !j.completed) return j.current[2];
  if (id === site.circuit && j?.restarting) return 'Cross your landing to restart the circuit.';
  if (id === site.homecoming && !(ctx.mask & flags.homecoming) && j?.departed)
    return (
      'Return to your landing site and ' + (j.rover.spec.lift ? 'dock' : 'board') + '. Recall skips this achievement.'
    );
  return entryText(ctx.world, id, ctx.mask);
}

export function routeLegend(id: Site, context: RouteContext, precise: boolean, ports: number) {
  const j = context.journey;
  const { distance, region } = navigate(id, context);
  const progress = j
    ? Math.round(j.circuitProgress * 100) + '% of this lap'
    : 'Landing sites ' + surveysFound(ports) + '/3';
  if (!precise) return 'Search   ·   ' + region + '   ·   ' + progress;
  let bearing =
    Math.abs(distance) < 10
      ? 'At target'
      : (distance < 0 ? 'West' : 'East') + ' ' + Math.round(Math.abs(distance) / 10) + ' m';
  if (id === site.homecoming && !(context.mask & flags.homecoming) && j && !j.departed) bearing = 'Travel 50 m out';
  if (id === site.circuit && !j?.restarting) bearing = 'Either direction';
  return (j ? '▼ Target   ▲ You' : '▼ Target') + '   ·   ' + bearing + '   ·   ' + progress;
}
