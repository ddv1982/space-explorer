import { veilHull } from './veil';
import type * as THREE from 'three';
import { buildPyreHerald } from './pyreHerald';
import { buildBastionBulwark } from './bastionBulwark';
import { buildChoirRegent } from './choirRegent';
import { buildHiveMaelstrom } from './hiveMaelstrom';
import { buildUmbralArk } from './umbralArk';
import { buildMarshalVectra } from './marshalVectra';
import { buildReefStalker } from './reefStalker';

/** Boss hulls keyed by sheet file (`boss-<style>`), each 88×56 logical, nose down. */
export const BOSS_BUILDERS: Record<string, () => THREE.Object3D> = {
  'capital-barrage': buildPyreHerald,
  'capital-bulwark': buildBastionBulwark,
  'capital-carrier': buildUmbralArk,
  'capital-choir': buildChoirRegent,
  'capital-pursuit': buildReefStalker,
  'capital-maelstrom': buildHiveMaelstrom,
  'capital-pressure': buildMarshalVectra,
  'boss-breaker': () => veilHull('breaker'),
  'boss-gemini': () => veilHull('gemini'),
  'boss-harvester': () => veilHull('harvester'),
  'boss-architect': () => veilHull('architect'),
};
