import { commandShip, fleetModels } from './fleet';
import { buildMechanism } from './mechanisms';
import { buildTransit } from './transit';
import { buildFrontier } from './frontier';
import { buildOrbital } from './orbital';
import type * as THREE from 'three';
import { buildAsteroid } from './asteroid';
import { buildBomber } from './bomber';
import { BOSS_BUILDERS } from './bosses';
import { buildDiver } from './diver';
import { buildDodger } from './dodger';
import { buildFighter } from './fighter';
import { buildGunship } from './gunship';
import { buildHelper } from './helper';
import { buildKestrel } from './kestrel';
import { buildLancer } from './lancer';
import { buildMine } from './mine';
import { buildBastionShip, buildFitting } from './playerShip';
import { buildScout } from './scout';
import { buildSower } from './sower';
import { buildSplitter } from './splitter';
import { buildSwarm } from './swarm';
import { buildSwarmling } from './swarmling';
import { buildTurret } from './turret';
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
  scout: buildScout,
  fighter: buildFighter,
  bomber: buildBomber,
  gunship: buildGunship,
  swarm: buildSwarm,
  swarmling: buildSwarmling,
  diver: buildDiver,
  dodger: buildDodger,
  sower: buildSower,
  lancer: buildLancer,
  splitter: buildSplitter,
  turret: buildTurret,
  mine: buildMine,
  asteroid: buildAsteroid,
  ...BOSS_BUILDERS,
};
