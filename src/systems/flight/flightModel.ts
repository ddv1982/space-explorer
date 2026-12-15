import { FLIGHT_EDGE_MARGIN } from '@/utils/flightFrame';

export interface FlightState {
  vx: number;
  vy: number;
  /** -1 is full left bank, 1 is full right bank. */
  bank: number;
}

export interface FlightParams {
  maxSpeed: number;
  /** Thrust in px/s² while steering, including reversals in normal flight. */
  acceleration: number;
  /** px/s² the ship sheds once the pilot lets go, so it coasts to rest. */
  drag: number;
  /** Lateral speed that shows the full bank frame. */
  bankFullSpeed: number;
  bankResponseMs: number;
}

const BRAKING_INSIDE_FIELD = 40;

/** Signed braking strength: -1 at the left limit, +1 at the right, zero in open space. */
export function edgePressure(x: number, width: number, buffer: number): number {
  if (!buffer) return 0;
  const distance = BRAKING_INSIDE_FIELD + buffer;
  const room = Math.min(x, width - x) + buffer - FLIGHT_EDGE_MARGIN;
  if (room >= distance) return 0;
  const side = x < width / 2 ? -1 : 1;
  // Settle at subpixel distance instead of creeping forever under held input.
  return room <= 0.5 ? side : side * (1 - room / distance) ** 2;
}

function limitOutward(vx: number, pressure: number, maxSpeed: number): number {
  if (vx * pressure <= 0) return vx;
  const limit = maxSpeed * (1 - Math.abs(pressure));
  return Math.sign(vx) * Math.min(Math.abs(vx), limit);
}

function approach(current: number, target: number, dtMs: number, tauMs: number): number {
  return current + (target - current) * (1 - Math.exp(-dtMs / tauMs));
}

/** Remember the release speed. A long coast keeps its original drag all the way to rest. */
export function keyboardCoastDrag(speed: number, drag: number) {
  // At normal thrust, 100 ms reaches 160 px/s and 200 ms reaches 320 px/s.
  const blend = Math.min(1, Math.max(0, (320 - speed) / 160));
  return drag + (1200 - drag) * blend * blend * (3 - 2 * blend);
}

/** Move toward the requested velocity without snapping through zero on a reversal. */
export function stepFlight(
  state: FlightState,
  desiredVx: number,
  desiredVy: number,
  dtMs: number,
  params: FlightParams,
  coastDrag = params.drag,
  pressure = 0
): FlightState {
  if (!Number.isFinite(dtMs) || dtMs <= 0) {
    return { ...state };
  }

  const seconds = dtMs / 1000;
  // Limit both momentum and demand so steering along the edge keeps its thrust.
  const currentVx = limitOutward(state.vx, pressure, params.maxSpeed);
  desiredVx = limitOutward(desiredVx, pressure, params.maxSpeed);
  const errorX = desiredVx - currentVx;
  const errorY = desiredVy - state.vy;
  const error = Math.hypot(errorX, errorY);
  const maxChange = (desiredVx || desiredVy ? params.acceleration : coastDrag) * seconds;

  let vx = desiredVx;
  let vy = desiredVy;
  if (error > maxChange) {
    vx = currentVx + (errorX / error) * maxChange;
    vy = state.vy + (errorY / error) * maxChange;
  }
  const speed = Math.hypot(vx, vy);
  if (speed > params.maxSpeed) {
    const scale = params.maxSpeed / speed;
    vx *= scale;
    vy *= scale;
  }

  const targetBank = Math.max(-1, Math.min(1, vx / params.bankFullSpeed));
  const bank = Math.max(-1, Math.min(1, approach(state.bank, targetBank, dtMs, params.bankResponseMs)));
  return { vx, vy, bank };
}

export function keyboardDesiredVelocity(
  horizontal: -1 | 0 | 1,
  vertical: -1 | 0 | 1,
  maxSpeed: number
): { vx: number; vy: number } {
  if (horizontal === 0 && vertical === 0) {
    return { vx: 0, vy: 0 };
  }
  const scale = horizontal !== 0 && vertical !== 0 ? Math.SQRT1_2 : 1;
  return { vx: horizontal * maxSpeed * scale, vy: vertical * maxSpeed * scale };
}
