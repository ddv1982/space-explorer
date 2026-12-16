import { flags, links, site, type Site } from '@/config/discoveries';
import { trails } from '@/config/trails';
import { regions } from '@/config/regions';
import { trips } from '@/config/fieldTrips';
import { minerals, type Surface } from '@/config/surfaces';
import { offsetTo, siteName } from './survey';
import type { Journey } from './journey';
import type { FieldTripState } from './fieldTrip';

export const groups = [
  { name: 'Landmarks & resources', items: [site.first, site.second, site.relay, site.sampleA, site.sampleB] },
  { name: 'Wonders & secrets', items: [site.station, site.secret, site.wonder, site.wildlife] },
  { name: 'Achievements', items: [site.circuit, site.homecoming] },
] as const;
export const milestones = [
  [1, 'Explorer rover paint'],
  [3, 'Long-range scanner'],
  [5, 'Kestrel recording'],
  [7, 'Dawn ship paint'],
  [10, 'Ancient guidance · reveal the terrain'],
  [13, 'Solenne coordinates'],
  [14, 'Oriole · The missing day'],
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

export function entryText(world: Surface, id: Site, mask: number) {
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
      return done ? plan.behaviour : plan.behaviour + ' ' + encounters[plan.encounter];
    case site.circuit:
      return done
        ? 'A complete route around the world.'
        : 'Circle the planet in either direction in one visit. A pass skips part of the road. Cross your landing to start a fresh lap after a shortcut.';
    case site.homecoming:
      return done
        ? 'You returned to the landing lights under your own power.'
        : 'Travel over 50 m away, then return to your landing lights and choose ' +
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

export function destination(id: Site, j: Journey, points: number[], trip: FieldTripState) {
  if (id === site.wildlife) return j.habitat;
  if (id === site.wonder) {
    if (j.onTrail) return j.goal;
    const [a, b] = j.plan.forks;
    return Math.abs(offsetTo(j.rover.x, a)) <= Math.abs(offsetTo(j.rover.x, b)) ? a : b;
  }
  if (id === site.station && trip.progress < 1) return trip.x;
  return points[id] ?? j.rover.landing;
}

export function prerequisite(id: Site, mask: number): Site {
  if (id !== site.relay || (mask & links) === links) return id;
  return mask & flags.first ? site.second : site.first;
}
