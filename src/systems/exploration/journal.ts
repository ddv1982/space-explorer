import { hints, encounters } from '@/config/fieldGuide';
import { surveysFound } from '@/config/expedition';
import { flags, site, type Site } from '@/config/discoveries';
import { trails } from '@/config/trails';
import { regions } from '@/config/regions';
import { minerals, type Surface } from '@/config/surfaces';
import { offsetTo, siteName, regionAt } from './survey';
import type { Journey } from './journey';

export function title(world: Surface, id: Site) {
  const plan = trails[world.event];
  switch (id) {
    case site.station:
      return world.front.name;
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
  return trails[world.event].behaviour + hints.study;
}

function entryText(world: Surface, id: Site, mask: number) {
  const plan = trails[world.event],
    region = regions[world.event],
    trip = world.front;
  const done = mask & (1 << id);
  switch (id) {
    case site.first:
    case site.second:
    case site.relay:
      return done ? world.log[id] : 'Pass through ' + region[id] + hints.roadside;
    case site.sampleA:
    case site.sampleB:
      return done
        ? minerals[world.samples[id - site.sampleA]]
        : hints.minerals + (id === site.sampleA ? 'Travel west from the first landing.' : hints.east);
    case site.station:
      return done ? trip.result : 'Coast or brake in the heart of ' + region[1] + hints.weather;
    case site.secret:
      return done ? region[5] : plan.secret + hints.secret;
    case site.wonder:
      return done
        ? plan.memory
        : 'Enter between the twin lamps' + (plan.opens ? ' at ' + plan.opens : '') + '. ' + plan.steps[0][2];
    case site.wildlife:
      return done ? studyNote(world) : plan.behaviour + ' ' + encounters[plan.encounter];
    case site.circuit:
      return done ? 'A complete route around the world.' : hints.lap;
    case site.homecoming:
      return done
        ? hints.returned
        : hints.home +
            (world.vehicle === 'Nomad' || world.vehicle === 'Atlas' ? 'Board' : 'Dock') +
            '. Recall skips this achievement.';
  }
}

interface RouteContext {
  world: Surface;
  points: number[];
  mask: number;
  journey?: Journey;
}

// Markers describe places. A moving habitat follows the local clock.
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

export function navigate(id: Site, { world, points, journey: j }: RouteContext) {
  const plan = trails[world.event],
    from = j?.rover.x ?? 0;
  let at = points[id] ?? j?.rover.landing ?? 0;
  if (id === site.wildlife) at = j?.habitat ?? plan.habitat;
  if (id === site.wonder) {
    const [a, b] = plan.forks;
    at = j?.onTrail ? j.goal : Math.abs(offsetTo(from, a)) <= Math.abs(offsetTo(from, b)) ? a : b;
  }
  const landing = id === site.circuit || id === site.homecoming;
  const region = regions[world.event][regionAt(at)];
  return { id, at, distance: offsetTo(from, at), region, landing };
}

export function clue(id: Site, ctx: RouteContext) {
  const { journey: j } = ctx;
  if (id === site.wonder && j?.onTrail && !j.completed) return j.current[2];
  if (id === site.circuit && j?.restarting) return hints.restart;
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
    : 'Available landings ' + surveysFound(ports) + '/3';
  if (!precise) return 'Search   ·   ' + region + '   ·   ' + progress;
  let bearing =
    Math.abs(distance) < 10
      ? 'At target'
      : (distance < 0 ? 'West' : 'East') + ' ' + Math.round(Math.abs(distance) / 10) + ' m';
  if (id === site.homecoming && !(context.mask & flags.homecoming) && j && !j.departed) bearing = 'Travel 50 m out';
  if (id === site.circuit && !j?.restarting) bearing = 'Either direction';
  return (j ? '▼ Target   ▲ You' : '▼ Target') + '   ·   ' + bearing + '   ·   ' + progress;
}
