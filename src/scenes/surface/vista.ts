import type { Frontier } from '@/systems/exploration/frontier';
import { skyTraffic } from './skyTraffic';
import type { fieldLog } from './fieldLog';
import { castShadow } from './shadow';
import { regionalLife } from './regionalLife';
import { overlook } from './overlook';
import { trailArt } from './trailArt';
import { flags } from '@/config/discoveries';
import type { SurveyTools } from '@/systems/exploration/surveyTools';
import { surveyLights } from './surveyLights';
import Phaser from 'phaser';
import { hullTint } from '@/config/mastery';
import type { ShipHullId } from '@/config/shipHulls';
import { ease } from '@/systems/flight/passage';
import { PARTICLE, PARTICLE_ATLAS, generateEffectsParticleTextures } from '@/systems/effects/particleTextureFactory';
import type { Rover } from '@/systems/exploration/rover';
import { landmarks } from './landmarks';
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
import { vehicle } from './vehicle';

export function surfaceVista(
  scene: Phaser.Scene,
  rover: Rover,
  points: number[],
  hull: ShipHullId,
  paint: number,
  bay: boolean,
  weather: Weather,
  trip: FieldTripState,
  frontier: Frontier,
  tools: SurveyTools,
  ports: number
) {
  generateEffectsParticleTextures(scene);
  const { world } = rover;
  const { journey } = tools;
  const creatures = regionalLife(scene, rover.world);
  const lookout = overlook(scene, tools);
  const scanner = surveyLights(scene, tools, points);
  const sky = daylight(scene, world, ports);
  const weatherLayer = climate(scene, world, weather);
  // This state travels from the simulation to the two shader passes every frame.
  const landscape: LandscapeState = {};
  const land = ground(scene, rover, points);
  const pilot = approachShip(scene, hull);
  const shipShadow = castShadow(scene, rover, pilot.image, true);
  if (!bay) pilot.image.setTint(hullTint(hull));
  const drive = vehicle(scene, rover, hull, rover.spec.lift ? pilot.image.tintTopLeft : paint);
  const life = ambient(scene, world);
  const traffic = skyTraffic(scene, frontier);
  const skyEvent = phenomena(scene, world);
  const sites = landmarks(scene, world, points);
  const beacon = fieldSignal(scene, rover, trip);
  const scenery = trailArt(scene, tools, ports);
  const underglow = rover.spec.lift
    ? null
    : scene.add.image(0, 0, PARTICLE_ATLAS, PARTICLE.glow).setBlendMode(Phaser.BlendModes.ADD).setDepth(5.5);
  const veil = scene.add.rectangle(0, 0, 1, 1, 0x030916).setOrigin(0).setDepth(12);
  let panorama = 0,
    previousTime = 0;
  return (
    time: number,
    hour: number,
    eventTime: number,
    scanTime: number,
    log: Pick<ReturnType<typeof fieldLog>, 'journal' | 'mask'>,
    arrival: number,
    leaving: boolean,
    boost: boolean,
    inside = false,
    idle = false
  ) => {
    const { width: w, height: h } = scene.scale;
    const mask = log.journal;
    const descent = ease(arrival / 0.76);
    const deploy = ease((arrival - 0.71) / 0.29);
    const speed = time ? Math.min(1, Math.abs(rover.speed) / 300) : 0;
    const dt = Math.min(0.1, time - previousTime);
    previousTime = time;
    const away = inside || journey.onTrail;
    const power = away || !time || leaving ? 0 : frontier.strength * deploy;
    const target = idle ? 1 : power * 0.48;
    panorama += (target - panorama) * (1 - Math.exp(-dt * (target ? 0.8 : 3.5)));
    if (Math.abs(target - panorama) < 0.001) panorama = target;
    const lens = (journey.wideView ? 0.75 : 1 - 0.19 * panorama) * (1 - 0.095 * speed);
    let z = Math.max(w / 3900, Math.min(w / 560, h / 640) * lens) * (0.78 + 0.22 * descent);
    const lead = time ? rover.lookAhead * 0.104 : 0;
    let left = rover.x - (w * (0.46 - lead)) / z;
    const hill = rover.bridge ? terrain(world, rover.x) : rover.wheels[1];
    let base = h * (1.22 - 0.5 * descent) + (hill * 0.66 + Math.max(0, rover.y - hill - 110) * 0.87) * z;
    if (time) base += z * (rover.impact * 5 - Math.min(34, Math.max(0, rover.y - hill - 26)) * 0.14);
    const station = !!(mask & flags.station);
    landscape.moment = Math.max(0, Math.min(1, eventTime / 14));
    landscape.repaired = !!(tools.sights.recorded & 2);
    landscape.eclipse = frontier.kind === 'eclipse' ? power : 0;
    if (frontier.kind === 'lights' && power && landscape.moment === 1) landscape.moment = frontier.progress;
    landscape.conditions = weatherLayer(
      rover.x,
      time,
      landscape.repaired || station,
      arrival,
      frontier.kind === 'front' ? power : 0
    );
    landscape.restore = station ? 1 : trip.progress;
    landscape.entry = 1 - descent;
    landscape.inside = inside;
    landscape.branch = journey.inside;
    landscape.progress = mask & flags.wonder ? 1 : journey.stepsDone / journey.plan.steps.length;
    const light = sky(hour, rover.x, 1.12 - 0.1 * descent - 0.1 * panorama, time, landscape);
    ({ left, base, z } = land(left, base, z, light, deploy, mask, away));
    const travel = rover.travel * Math.min(w / 560, h / 640);
    light.scan(time ? tools.sweep : 0);
    const resonance = skyEvent(time, eventTime, travel, journey.inside);
    life(light, resonance, away);
    creatures(light, travel, away || resonance > 0 || (frontier.kind === 'flock' && power > 0.15));
    traffic(time, away || deploy < 1 || leaving, rover.travel, light.detail);
    lookout(left, base, z, light, away || deploy < 1);
    scanner(left, base, z, light, log.mask, deploy);
    const lamp = drive(left, base, z, time, deploy, boost, light, journey.inside, scanTime);
    scenery(left, base, z, light, mask, inside, lamp);
    sites?.(left, base, z, light, lamp, mask, away);
    beacon(left, base, z, time, deploy === 1 && light.detail, away);
    // The carrier meets the pilot wherever recall was requested.
    const flying = !!rover.spec.lift;
    const site = (leaving ? rover.x : rover.landing) - 165;
    const shipX = (site - left) * z;
    const shipSize = (250 - 65 * descent) * z;
    const shipY = base - (terrain(world, site) + rover.spec.lift) * z - shipSize * (flying ? 0.07 : 0.23);
    const distance = Math.abs(journey.home) * z;
    const visible =
      leaving && distance > w * 0.25 ? ease((1 - arrival) * 7) : 1 - ease((distance - w * 0.56) / (w * 0.26));
    pilot.place(
      shipX + (1 - descent) * w * 0.36,
      Phaser.Math.Linear(h * 0.16, shipY, descent),
      shipSize,
      0.72 * (1 - descent),
      0.86 * (1 - descent),
      away ? 0 : flying ? 1 - Math.min(1, deploy * 3) : visible
    );
    shipShadow(
      base,
      z,
      light,
      site + ((1 - descent) * w * 0.36) / z,
      (shipSize * 0.23) / z,
      ((1 - descent) * h * 0.55) / z
    );
    // The light belongs to the parked hull, never to an empty patch of road.
    underglow
      ?.setPosition(shipX, shipY + shipSize * 0.225)
      .setDisplaySize(shipSize * 0.94, shipSize * 0.16)
      .setTint(journey.lapped ? 0xffcd6e : 0x84eaff)
      .setAlpha(pilot.image.alpha * deploy * (0.82 - 0.39 * light.day));
    const veilAlpha = 1 - ease(arrival * 5);
    veil.setVisible(veilAlpha > 0.001);
    if (veil.visible) veil.setDisplaySize(w, h).setAlpha(veilAlpha);
    return light;
  };
}
