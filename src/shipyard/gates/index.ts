import type { Surface } from '../../config/surfaces';
import { carrierGate } from './carrier';
import { cathedralGate } from './cathedral';
import { escapementGate } from './escapement';
import { foundryGate } from './foundry';
import type { GateModel } from './kit';
import { lanternGate } from './lantern';
import { loomGate } from './loom';
import { organGate } from './organ';

export const GATE_MODELS: Partial<Record<Surface['event'], GateModel>> = {
  embers: foundryGate,
  clock: escapementGate,
  nursery: lanternGate,
  beacon: carrierGate,
  choir: organGate,
  windows: cathedralGate,
  sails: loomGate,
};
export { GATE_FRAME, PART_FRAME } from './kit';
