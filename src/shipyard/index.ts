import { commandShip, fleetModels } from './fleet';
import { buildMechanism } from './mechanisms';
import { buildTransit } from './transit';
import { buildFrontier } from './frontier';
import { buildOrbital } from './orbital';
import type * as THREE from 'three';
import { buildAsteroid } from './asteroid';
import { BOSS_BUILDERS } from './bosses';
import { HOSTILES } from './makes';
import { buildHelper } from './helper';
import { buildKestrel } from './kestrel';
import { buildKorven } from './korven';
import { buildBastionShip, buildFitting } from './playerShip';
import { buildVanguard } from './vanguard';

/**
 * Shipyard model per sheet `file` (see SHIPYARD_SPRITES). Bank sheets call the builder once with
 * frame 0; variant sheets call it once per frame so each frame can be a distinct shape.
 */
export const MODEL_BUILDERS: Record<string, (frame: number) => THREE.Object3D> = {
  ...fleetModels,
  command: commandShip,
  mechanisms: buildMechanism,
  orbital: buildOrbital,
  frontier: buildFrontier,
  transit: buildTransit,
  player: buildVanguard,
  kestrel: buildKestrel,
  bastion: buildBastionShip,
  fittings: buildFitting,
  helper: buildHelper,
  korven: buildKorven,
  ...HOSTILES,
  asteroid: buildAsteroid,
  ...BOSS_BUILDERS,
};
