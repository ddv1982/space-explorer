import { veilHull } from './veil';
import type * as THREE from 'three';
import { buildPyreHerald } from './pyreHerald';
import { buildBastionBulwark } from './bastionBulwark';
import { buildBossCarrier } from './bossCarrier';
import { buildBossMaelstrom } from './bossMaelstrom';
import { buildMarshalVectra } from './marshalVectra';
import { buildReefStalker } from './reefStalker';

/** Boss hulls keyed by sheet file (`boss-<style>`), each 88×56 logical, nose down. */
export const BOSS_BUILDERS: Record<string, () => THREE.Object3D> = {
  'capital-barrage': buildPyreHerald,
  'capital-bulwark': buildBastionBulwark,
  'boss-carrier': buildBossCarrier,
  'capital-pursuit': buildReefStalker,
  'boss-maelstrom': buildBossMaelstrom,
  'capital-pressure': buildMarshalVectra,
  'boss-breaker': () => veilHull('breaker'),
  'boss-gemini': () => veilHull('gemini'),
  'boss-harvester': () => veilHull('harvester'),
  'boss-architect': () => veilHull('architect'),
};
