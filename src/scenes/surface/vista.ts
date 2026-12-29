import type { Frontier } from '@/systems/exploration/frontier';
import { skyTraffic } from './skyTraffic';
import type { discoveryLedger } from '@/systems/exploration/discoveryLedger';
import { arrivalArt } from './arrival';
import type { Landing } from '@/systems/exploration/landing';
import { regionalLife } from './regionalLife';
import type { Guest, Wonder } from './wonders/wonder';
import { lakeLife } from './lakeLife';
import { reeds } from './reeds';
import { overlook } from './overlook';
import { wildlifeView } from './wildlife';
import { trailArt } from './trailArt';
import { flags } from '@/config/discoveries';
import type { SurveyTools } from '@/systems/exploration/surveyTools';
import { surveyLights } from './surveyLights';
import { hullTint } from '@/config/mastery';
import type { ShipHullId } from '@/config/shipHulls';
import { anticipation, beyondFalls, depth, vault } from '@/systems/exploration/forces';
import { ease } from '@/systems/flight/passage';
import { generateEffectsParticleTextures, PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';

import { landmarks } from './landmarks';
import { offsetTo } from '@/systems/exploration/survey';
import { hillside, lens } from '@/systems/exploration/framing';
import { terrain } from '@/systems/exploration/terrain';
import { climate } from './climate';
import type { Weather } from './navigation';
import { approachShip } from '../passage/vista';
import { ambient } from './ambient';
import { phenomena } from './phenomena';
import { ground } from './ground';
import { fieldSignal } from './fieldSignal';
import type { FieldTripState } from '@/systems/exploration/fieldTrip';
import { daylight, type LandscapeState } from './light';
import { returning } from './returning';
import { vehicle } from './vehicle';

export interface VistaFrame {
  time: number;
  hour: number;
  eventTime: number;
  scanTime: number;
  boost: boolean;
  idle: boolean;
  /** The closing show has the picture. */
  showing: boolean;
}

export function surfaceVista({
  scene,
  points,
  hull,
  pose,
  paint,
  run,
  weather,
  front,
  trip,
  frontier,
  tools,
  log,
  guest,
  quiet,
}: {
  scene: Phaser.Scene;
  points: number[];
  hull: ShipHullId;
  pose: Landing;
  paint: number;
  run: boolean;
  weather: Weather;
  front: import('@/systems/exploration/weatherFront').WeatherFront;
  trip: FieldTripState;
  frontier: Frontier;
  tools: SurveyTools;
  /** The living wonder of this world, if it has one. */
  guest: Guest;
  quiet(): boolean;
  log: Pick<ReturnType<typeof discoveryLedger>, 'journal' | 'mask' | 'networkCount'>;
}) {
  const ports = log.networkCount;
  generateEffectsParticleTextures(scene);
  const { rover } = pose;
  const { world, spec, wonder } = rover;
  const { event } = world;
  const ice = event === 'leviathan';
  const skimming = world.vehicle === 'Skimming';
  const { journey } = tools;
  const creatures = regionalLife(scene, rover.world);
  const lookout = overlook(scene, tools);
  const scanner = surveyLights(scene, tools, points);
  const seeds = Array.from({ length: 12 }, (_, i) =>
    scene.add
      .image(0, 0, PARTICLE_ATLAS, PARTICLE.glow)
      .setDepth(5)
      .setBlendMode(1)
      .setTint(i % 2 ? world.colour : 0xfff4bf)
      .setVisible(false)
  );
  const sky = daylight(scene, world, ports);
  const weatherLayer = climate(scene, world, weather);
  // This state travels from the simulation to the two shader passes every frame.
  let reply = 0;
  // Capture before the first drive. A new find changes the next visit.
  const landscape: LandscapeState = { conditions: front, returning: !!(log.journal & flags.wonder) };
  const homecoming = landscape.returning ? returning(scene, rover) : undefined;
  const land = ground(scene, rover, points);
  const pilot = approachShip(scene, hull);

  if (!run) pilot.image.setTint(hullTint(hull));
  const fly = arrivalArt(scene, pose, hull, pilot);
  const drive = vehicle(scene, pose, hull, spec.lift ? pilot.image.tintTopLeft : paint);
  const life = ambient(scene, world);
  const traffic = skyTraffic(scene, frontier, tools);
  const skyEvent = phenomena(scene, world, rover);
  const sites = landmarks(scene, world, points);
  const beacon = fieldSignal(scene, rover, trip);
  const flock = wildlifeView(scene, tools);
  const scenery = trailArt(scene, journey);
  let being: ReturnType<Wonder['view']> | undefined;
  const roadside = event === 'shoal' ? reeds(scene, rover, points, quiet) : undefined;
  const lake = event === 'shoal' ? lakeLife(scene, rover) : undefined;
  let panorama = 0,
    downhill = 0,
    previousTime = 0;
  return ({ time, hour, eventTime, scanTime, boost, idle, showing }: VistaFrame) => {
    const visitor = guest.current?.visitor;
    if (guest.current) being ??= guest.current.living.view(scene, rover, guest.current.visitor);
    const { width: w, height: h } = scene.scale;
    const mask = log.journal;
    const m = pose;
    const { progress: arrival, leaving } = m;
    const descent = m.down;
    const scale = Math.min(w / 560, h / 640);
    const deploy = spec.lift ? ease((arrival - 0.34) / 0.18) : m.roll;
    const speed = time ? Math.min(1, Math.abs(rover.speed) / 300) : 0;
    const dt = Math.min(0.1, time - previousTime);
    previousTime = time;
    const branch = m.cut ? 0 : journey.inside;
    const power = !time || leaving ? 0 : frontier.strength * deploy;
    const target = idle ? 1 : power * 0.48;
    panorama += (target - panorama) * (1 - Math.exp(-dt * (target ? 0.8 : 3.5)));
    if (Math.abs(target - panorama) < 0.001) panorama = target;
    const closeup = spec.lift || m.pickup ? 0 : ease((arrival - 0.39) / 0.21) * (1 - ease((arrival - 0.84) / 0.16));
    const roof = event === 'gravity' ? branch : 0;
    const hill = hillside(rover);
    // Look past the next foundation. Ease the lens, leaving the axle and
    // horizon projections on the same transform throughout a reversal.
    const drop = speed ? ease((hill - terrain(world, rover.x + rover.lookAhead * 460) - 48) / 110) * speed : 0;
    downhill += (drop - downhill) * (time ? 1 - Math.exp(-dt * 2) : 1);
    const wide = (journey.wideView ? 0.75 : 1 - 0.19 * panorama) * (1 - 0.095 * speed - 0.06 * roof - 0.23 * downhill);
    let z =
      Math.max(w / 3900, scale * wide * (1 + Math.min(0.62, Math.max(0, w / h - 0.95)) * closeup)) *
      (0.78 + 0.22 * descent);
    const lead = time ? rover.lookAhead * (0.104 + 0.024 * speed) : 0;
    // Keep the parked ship in frame on portrait screens. Release the
    // extra framing gradually as the player drives away.
    const home = spec.lift || m.pickup ? 0 : ease((410 - Math.abs(journey.home)) / 370);
    const framing = Math.max(154 * closeup, home * (394 - (w * 0.46) / z));
    let left = rover.x - framing - (w * (0.46 + 0.04 * closeup - lead)) / z;
    let base = h * (1.65 - 0.93 * descent) + lens(rover, roof) * z;
    // Still needs the lower waterline from landing, without a camera move when the medusa arrives.
    if (event === 'nursery') base -= h * (time ? 0.09 * (visitor?.hush ?? 0) : 0.11 * descent);
    // The top gantry clears the clock hub on wide and portrait screens.
    // Leave room above it for the train raised by the outer counterweights.
    if (event === 'clock')
      base -= ease((1050 - Math.abs(rover.x - wonder.centre)) / 850) * (0.335 * Math.min(w, h) - 135 * z);
    if (time) base += z * (rover.impact * 2 - Math.min(34, Math.max(0, rover.y - hill - 26)) * 0.14);
    if (time && !spec.lift && speed > 0) {
      const weight = anticipation(world, rover.x);
      if (weight) base += weight * z * speed * 0.19 * (terrain(world, rover.x + rover.lookAhead * 154) - hill);
    }
    if (roof) base += roof * (Math.max(h * 0.704, (h + vault * z) / 2) - base);
    const station = !!(mask & flags.station);
    // Reveal the region as the ship clears the clouds. This clock is
    // visual only; discovery, scoring and dialogue start after deployment.
    const arrivalEvent = !ice && !leaving && arrival < 1 && time && arrival >= 0.39 && arrival <= 0.89;
    const reveal = arrivalEvent ? (arrival - 0.39) * 28 : eventTime;
    landscape.response = event === 'migration' ? wonder.response * (1 - journey.fall) : wonder.response;
    if (event === 'shoal') {
      const facing = idle && Math.abs(rover.speed) < 1 ? rover.direction : 0;
      reply += (facing - reply) * (time ? 1 - Math.exp(-dt * 1.4) : 1);
      landscape.reply = reply;
    }
    landscape.moment = Math.max(0, Math.min(1, reveal / 14));
    landscape.repaired = !!(tools.sights.recorded & 2);
    landscape.eclipse = Math.max(
      frontier.kind === 'eclipse' ? power : 0,
      event === 'windows' ? branch * (0.92 - 0.45 * wonder.response) : 0
    );
    if (frontier.kind === 'lights' && power && landscape.moment === 1) landscape.moment = frontier.progress;
    landscape.restore = station ? 1 : trip.progress;
    landscape.entry = 1 - descent;
    landscape.branch = branch;
    // On Aurelia the first accepted climb opens the way down. Only the
    // far curtain beyond that dive can admit sunlight, even on a return.
    landscape.progress =
      event === 'garden'
        ? journey.stepsDone < 2
          ? journey.stepsDone
          : 1 + ease(1 - Math.abs(rover.x - journey.stepX(2)) / 390)
        : mask & flags.wonder
          ? 1
          : journey.progress;
    const light = sky(hour, rover.x, 1.12 - 0.1 * descent - 0.1 * panorama, time, landscape);
    weatherLayer(light, arrival, wonder.response * branch);
    // Skimmers use the unaltered 2D projection. Stage the calf and survey
    // lights before uploading the water uniforms. Land requires the mesh projection.
    const studied = !!(mask & flags.wildlife);
    const { rig } = light;
    // The calm-water blend is shared by the sky and its reflection.
    rig[3] =
      event === 'suns'
        ? Math.max(1 - ease(Math.abs(rover.lookAhead) * 2), wonder.balance)
        : event === 'choir'
          ? journey.stepsDone
          : event === 'migration'
            ? (spec.lift - rover.y) / 240
            : journey.reply;
    // Everything that would cross the picture yields from its very first frame.
    light.aura.gaze = !!visitor?.active;
    if (skimming) {
      flock(left, base, z, light, branch, studied, leaving, reveal);
      scanner(left, base, z, light, log.mask, deploy);
    }
    // The shore, the plants and the music take its light, so it goes first.
    being?.shine(left, z, light);
    if (visitor?.active) {
      visitor.distance = Math.abs(light.aura.x - ((rover.x - left) * z) / w);
      light.aura.power = Math.min(
        1,
        light.aura.power * (1.35 - 0.35 * light.day) + 0.26 * visitor.warmth * visitor.hush
      );
    }
    const road = land(left, base, z, light, deploy, mask);
    ({ left, base, z } = road);
    if (!skimming) scanner(left, base, z, light, log.mask, deploy);
    const travel = rover.travel * scale;
    // Bind to the actual deck after projection. The sail and its mirror
    // use the accepted approach, so reversing cannot swap the two ends.
    if (event === 'sails' || event === 'clock' || event === 'dawn') {
      const sail = event === 'sails';
      const x = sail ? journey.stepX(2) : rover.x;
      rig[0] = ((x - left) * z) / w;
      rig[1] = 1 - (base - (event === 'dawn' ? rover.y : rover.surface(x)) * z) / h;
      rig[2] = sail ? ((journey.heart - left) * z) / w : event === 'dawn' ? rover.direction : wonder.balance;
    } else if (!skimming && event !== 'shoal' && event !== 'choir' && event !== 'migration') {
      rig[0] = left;
      rig[1] = base / z - rover.y;
      rig[2] = h / z;
      rig[3] = event === 'embers' ? rover.direction : rover.y;
    }
    being?.draw(left, base, z, light, road.deep);
    const sheltered = event === 'shoal' && beyondFalls(rover.x) > 0;
    const trail = tools.trail;
    const direction =
      trail && !sheltered && !branch && !leaving && !showing ? Math.sign(offsetTo(rover.x, trail[0])) : 0;
    const start = (rover.x - left) * z;
    for (let i = 0; i < seeds.length; i++) {
      const seed = seeds[i];
      if (!direction) {
        if (seed.visible) seed.setVisible(false);
        continue;
      }
      const u = (time * 0.28 + i / seeds.length) % 1;
      const arch = Math.sin(Math.PI * u);
      const x = start + (direction > 0 ? w - start : -start) * u;
      const y = base - (rover.y + 55) * z - h * arch * (0.11 + 0.03 * Math.sin(12 * u + i));
      const size = (i % 2 ? 48 : 17) * Math.max(0.7, scale);
      seed
        .setVisible(true)
        .setPosition(x, y)
        .setDisplaySize(size, size * 0.66)
        .setAlpha(arch * (i % 2 ? 0.48 : 1));
    }
    light.scan(time ? tools.sweep : 0);
    // Give the guide, the local pod and the wave escort priority over a flyby.
    const distance = ice ? Math.abs(offsetTo(rover.x, journey.habitat)) : 0;
    const busy = ice && (leaving || !!tools.companion);
    const cover = ice ? Math.max(branch, 1 - ease((distance - 640) / 420)) : branch;
    const resonance = skyEvent(
      light,
      sheltered || busy ? 14 : reveal,
      travel,
      cover,
      roof ? ease((depth(world, rover.x) - 350) / 185) : 0,
      left,
      base,
      z
    );
    life(light, resonance, sheltered || arrival < 0.43);
    const escort = branch > 0 && event === 'migration';
    creatures?.(
      light,
      travel,
      sheltered || escort || arrival < 0.47 || resonance > 0 || (frontier.kind === 'flock' && power > 0.15)
    );
    traffic(
      light,
      sheltered ||
        deploy < 1 ||
        leaving ||
        (escort && frontier.kind === 'flock') ||
        (ice && (cover > 0 || busy || reveal < 18)),
      dt,
      left,
      base,
      z,
      reveal,
      front.rainbow,
      studied
    );
    homecoming?.(left, base, z, light, branch);
    lookout(left, base, z, light, deploy < 1);
    const lamp = drive(
      left,
      base,
      z,
      time,
      deploy,
      boost,
      light,
      branch,
      scanTime,
      m.height,
      1 - ease((arrival - 0.48) / 0.52),
      road.deep
    );
    if (!skimming) flock(left, base, z, light, branch, studied, leaving);
    const calm = deploy === 1 && !branch && !leaving && !visitor?.active;
    roadside?.(left, base, z, light, calm);
    lake?.(left, base, z, light, calm && !showing);
    // Flights that began first, and the shadow under the ice, may finish before it comes.
    if (visitor) visitor.held = light.aura.busy || (ice && light.ice[0] > 0 && light.ice[0] < 1);
    scenery(left, base, z, light, mask, branch, lamp);
    sites?.(left, base, z, light, lamp, mask);
    beacon(left, base, z, light, deploy === 1 && light.detail);
    fly(left, base, z, light);
    return light;
  };
}
