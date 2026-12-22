import type * as THREE from 'three';
import type { ShipHullId } from '../../config/shipHulls';
import { buildBastion } from './bastion';
import { buildEclipse } from './eclipse';
import { buildFalcon } from './falcon';
import { buildKestrel } from './kestrel';
import { buildLeviathan } from './leviathan';
import { buildOriole } from './oriole';
import { buildSpectre } from './spectre';
import { buildTempest } from './tempest';
import { buildVanguard } from './vanguard';

/** Every ship the player can fly. Each has its own body plan; none share a wing or a fuselage. */
export const HULLS: Record<ShipHullId, () => THREE.Group> = {
  vanguard: buildVanguard,
  falcon: buildFalcon,
  bastion: buildBastion,
  spectre: buildSpectre,
  kestrel: buildKestrel,
  tempest: buildTempest,
  leviathan: buildLeviathan,
  eclipse: buildEclipse,
  oriole: buildOriole,
};
