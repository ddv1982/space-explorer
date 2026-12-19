import { hints, encounters } from '@/config/fieldGuide';
import { surveysFound } from '@/config/expedition';
import { flags, site, type Site } from '@/config/discoveries';
import { trails } from '@/config/trails';
import { regions } from '@/config/regions';
import { minerals, surfaces, type Surface } from '@/config/surfaces';
import { offsetTo, siteName, regionAt, stepPosition, habitat, arrivalHour, onDeck } from './survey';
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

function entryText(id: Site, { world, mask, points }: RouteContext) {
  const plan = trails[world.event],
    region = regions[world.event],
    trip = world.front;
  const done = mask & (1 << id);
  switch (id) {
    case site.first:
    case site.second:
    case site.relay:
      return done ? world.log[id] : region[id] + ' · ' + world.clues[id];
    case site.sampleA:
    case site.sampleB:
      return done
        ? minerals[world.samples[id - site.sampleA]]
        : onDeck(plan, points[id])
          ? hints.bridge
          : world.vehicle === 'Skimming' && world.event !== 'leviathan'
            ? hints.ripple
            : hints.minerals;
    case site.station:
      return done ? trip.result : hints.centre + region[1] + hints.weather;
    case site.secret:
      return done ? region[5] : plan.secret + ' ' + plan.reveal[1] + '.' + hints.secret;
    case site.wonder:
      return done ? plan.memory : plan.steps[0][2];
    case site.wildlife:
      return done ? studyNote(world) : plan.behaviour + ' ' + encounters[plan.encounter];
    case site.circuit:
      return done ? hints.circled : hints.lap;
    case site.homecoming:
      return done
        ? hints.returned
        : hints.home + (world.vehicle === 'Nomad' || world.vehicle === 'Atlas' ? 'Board' : 'Dock') + hints.recall;
  }
}

interface RouteContext {
  world: Surface;
  points: number[];
  mask: number;
  journey?: Journey;
}

// The drawing and hit test consume the same positions, including a moving habitat.
export function routeMarkers(ctx: RouteContext) {
  return [...ctx.points, navigate(site.wonder, ctx).at, navigate(site.wildlife, ctx).at].map((at, id) => ({
    at,
    id: id as Site,
  }));
}

export function markerAt(x: number, places: { at: number; id: number }[]) {
  return places.reduce((best, p) => (Math.abs(x - p.at) < Math.abs(x - best.at) ? p : best)).id;
}

export function navigate(id: Site, { world, points, journey: j }: RouteContext) {
  const plan = trails[world.event],
    from = j?.rover.x ?? 0;
  let at = points[id] ?? j?.rover.landing ?? 0;
  if (id === site.wildlife) at = j?.habitat ?? habitat(plan, arrivalHour(surfaces.indexOf(world) + 1));
  if (id === site.wonder) at = j?.goal ?? stepPosition(plan, (plan.span[0] + plan.span[1]) / 2, 0, from);
  const landing = id === site.circuit || id === site.homecoming;
  const region = regions[world.event][regionAt(at)];
  return { id, at, distance: offsetTo(from, at), region, landing };
}

export function clue(id: Site, ctx: RouteContext) {
  const { journey: j } = ctx;
  if ((id === site.sampleA || id === site.sampleB) && !(ctx.mask & (1 << id))) {
    const { distance, region } = navigate(id, ctx);
    return (
      entryText(id, ctx) +
      region +
      (Math.abs(distance) < 68 ? '' : distance < 0 ? ' · West' : ' · East') +
      (j ? '' : ' of the first landing') +
      '.'
    );
  }
  if (id === site.secret && j?.riding && !(ctx.mask & flags.secret)) return j.echoHint;
  if (id === site.wonder && j && !j.completed && !(ctx.mask & flags.wonder)) return j.current[2];
  if (id === site.homecoming && !(ctx.mask & flags.homecoming) && j?.departed)
    return hints.returning + (j.rover.spec.lift ? 'dock' : 'board') + hints.recall;
  return entryText(id, ctx);
}

export function routeLegend(id: Site, context: RouteContext, precise: boolean, ports: number) {
  const j = context.journey;
  const { distance, region } = navigate(id, context);
  const progress = j
    ? Math.round(j.circuitProgress * 100) + '% of this lap'
    : 'From first landing · ' + surveysFound(ports) + '/3 landings';
  if (!precise) return 'Search   ·   ' + region + '   ·   ' + progress;
  let bearing =
    Math.abs(distance) < 10
      ? 'At target'
      : (distance < 0 ? 'West' : 'East') + ' ' + Math.round(Math.abs(distance) / 10) + ' m';
  if (id === site.homecoming && !(context.mask & flags.homecoming) && j && !j.departed) bearing = 'Travel 50 m out';
  if (id === site.circuit) bearing = 'Either direction';
  return (j ? '▼ Target   ▲ You' : '▼ Target') + '   ·   ' + bearing + '   ·   ' + progress;
}
