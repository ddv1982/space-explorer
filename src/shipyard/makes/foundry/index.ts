import { buildBomber, buildGunship, buildSower, buildTurret } from './heavy';
import {
  buildDiver,
  buildDodger,
  buildFighter,
  buildLancer,
  buildMine,
  buildScout,
  buildSplitter,
  buildSwarm,
  buildSwarmling,
} from './light';

export const FOUNDRY = {
  fighter: buildFighter,
  scout: buildScout,
  swarm: buildSwarm,
  swarmling: buildSwarmling,
  diver: buildDiver,
  dodger: buildDodger,
  lancer: buildLancer,
  splitter: buildSplitter,
  mine: buildMine,
  gunship: buildGunship,
  sower: buildSower,
  bomber: buildBomber,
  turret: buildTurret,
};
