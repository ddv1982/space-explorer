import type { Surface } from '../../config/surfaces';
import { answerGate } from './answer';
import { aqueductGate } from './aqueduct';
import { carrierGate } from './carrier';
import { cathedralGate } from './cathedral';
import { escapementGate } from './escapement';
import { foundryGate } from './foundry';
import type { GateModel } from './kit';
import { harpGate } from './harp';
import { lanternGate } from './lantern';
import { loomGate } from './loom';
import { looseGate } from './loose';
import { mastGate } from './mast';
import { organGate } from './organ';
import { ribGate } from './ribs';
import { sundialGate } from './sundial';

export const GATE_MODELS: Partial<Record<Surface['event'], GateModel>> = {
  shoal: harpGate,
  leviathan: mastGate,
  embers: foundryGate,
  clock: escapementGate,
  nursery: lanternGate,
  beacon: carrierGate,
  choir: organGate,
  windows: cathedralGate,
  sails: loomGate,
  gravity: looseGate,
  garden: aqueductGate,
  suns: sundialGate,
  migration: ribGate,
  dawn: answerGate,
};
export { GATE_FRAME, PART_FRAME } from './kit';
