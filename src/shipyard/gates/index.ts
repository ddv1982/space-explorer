import type { Surface } from '../../config/surfaces';
import { carrierGate } from './carrier';
import { escapementGate } from './escapement';
import { foundryGate } from './foundry';
import type { GateModel } from './kit';
import { lanternGate } from './lantern';

export const GATE_MODELS: Partial<Record<Surface['event'], GateModel>> = {
  embers: foundryGate,
  clock: escapementGate,
  nursery: lanternGate,
  beacon: carrierGate,
};
export { GATE_FRAME, PART_FRAME } from './kit';
