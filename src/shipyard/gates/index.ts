import type { Surface } from '../../config/surfaces';
import { foundryGate } from './foundry';
import type { GateModel } from './kit';

export const GATE_MODELS: Partial<Record<Surface['event'], GateModel>> = { embers: foundryGate };
export { GATE_FRAME } from './kit';
