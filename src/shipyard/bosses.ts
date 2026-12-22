import { buildArchitect } from './architect';
import { buildArchitectShell } from './architectShell';
import { buildGemini } from './gemini';
import { buildHarvester } from './harvester';
import { buildWorldbreaker } from './worldbreaker';
import type * as THREE from 'three';
import { buildPyreHerald } from './pyreHerald';
import { buildBastionBulwark } from './bastionBulwark';
import { buildChoirRegent } from './choirRegent';
import { buildHiveMaelstrom } from './hiveMaelstrom';
import { buildOmegaNull } from './omegaNull';
import { buildUmbralArk } from './umbralArk';
import { buildMarshalVectra } from './marshalVectra';
import { buildReefStalker } from './reefStalker';

/** Boss hulls keyed by sheet file (`capital-<style>`), nose down. */
export const BOSS_BUILDERS: Record<string, () => THREE.Object3D> = {
  'capital-barrage': buildPyreHerald,
  'capital-bulwark': buildBastionBulwark,
  'capital-carrier': buildUmbralArk,
  'capital-choir': buildChoirRegent,
  'capital-pursuit': buildReefStalker,
  'capital-eclipse': buildOmegaNull,
  'capital-maelstrom': buildHiveMaelstrom,
  'capital-pressure': buildMarshalVectra,
  'capital-breaker': buildWorldbreaker,
  'capital-gemini': buildGemini,
  'capital-harvester': buildHarvester,
  'capital-architect': buildArchitect,
  'architect-shell': buildArchitectShell,
};
