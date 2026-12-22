import type { Surface } from '../../config/surfaces';
import { answerGate } from './answer';
import { carrierGate } from './carrier';
import { cathedralGate } from './cathedral';
import { escapementGate } from './escapement';
import { foundryGate } from './foundry';
import type { GateModel } from './kit';
import { harpGate } from './harp';
import { loomGate } from './loom';
import { organGate } from './organ';
import { ribGate } from './ribs';

export const GATE_MODELS: Partial<Record<Surface['event'], GateModel>> = {
  shoal: harpGate,
  embers: foundryGate,
  clock: escapementGate,
  beacon: carrierGate,
  choir: organGate,
  windows: cathedralGate,
  sails: loomGate,
  migration: ribGate,
  dawn: answerGate,
};
export { GATE_FRAME, PART_FRAME } from './kit';
