import { commandShip } from './commandShip';
import { buildMechanism } from './mechanisms';
import { buildTransit } from './transit';
import { buildFrontier } from './frontier';
import { buildOrbital } from './orbital';
import type * as THREE from 'three';
import { buildAsteroid } from './asteroid';
import { BOSS_BUILDERS } from './bosses';
import { HOSTILES } from './makes';
import { buildHelper } from './helper';
import { HULLS } from './hulls';
import { buildKorven } from './korven';
import { buildMagpie } from './magpie';
import { buildSleeper } from './sleeper';
import { buildMirror } from './mirror';
import { buildTether } from './tether';
import { buildFitting } from './fittings';
import { buildRefit } from './refits';

/**
 * Shipyard model per sheet `file` (see SHIPYARD_SPRITES). Bank sheets call the builder once with
 * frame 0; variant sheets call it once per frame so each frame can be a distinct shape.
 */
export const MODEL_BUILDERS: Record<string, (frame: number) => THREE.Object3D> = {
  ...HULLS,
  command: commandShip,
  mechanisms: buildMechanism,
  orbital: buildOrbital,
  frontier: buildFrontier,
  transit: buildTransit,
  player: HULLS.vanguard,
  fittings: buildFitting,
  refits: buildRefit,
  helper: buildHelper,
  korven: buildKorven,
  magpie: buildMagpie,
  tether: buildTether,
  sleeper: buildSleeper,
  mirror: buildMirror,
  ...HOSTILES,
  asteroid: buildAsteroid,
  'asteroid-blockade': (frame) => buildAsteroid(frame, 'ice'),
  'asteroid-veil': (frame) => buildAsteroid(frame, 'crystal'),
  ...BOSS_BUILDERS,
};
