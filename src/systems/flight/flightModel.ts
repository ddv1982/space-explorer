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
  /** Gentler thrust for small adjustments, with independent braking on release and reversal. */
  precisionAcceleration: number;
  precisionBrake: number;
  /** Lateral speed that shows the full bank frame. */
  bankFullSpeed: number;
  bankResponseMs: number;
}

function approach(current: number, target: number, dtMs: number, tauMs: number): number {
  return current + (target - current) * (1 - Math.exp(-dtMs / tauMs));
}

/** Move toward the requested velocity without snapping through zero on a reversal. */
export function stepFlight(
  state: FlightState,
  desiredVx: number,
  desiredVy: number,
  dtMs: number,
  params: FlightParams,
  precision = false
): FlightState {
  if (!Number.isFinite(dtMs) || dtMs <= 0) {
    return { ...state };
  }

  const seconds = dtMs / 1000;
  const errorX = desiredVx - state.vx;
  const errorY = desiredVy - state.vy;
  const error = Math.hypot(errorX, errorY);
  const targetSpeedSq = desiredVx ** 2 + desiredVy ** 2;
  const alignment = state.vx * desiredVx + state.vy * desiredVy;
  const thrust = precision ? params.precisionAcceleration : params.acceleration;
  let maxChange = thrust * seconds;
  if (targetSpeedSq === 0) {
    maxChange = (precision ? params.precisionBrake : params.drag) * seconds;
  } else if (precision && alignment < 0) {
    // Brake to neutral first, then use precision thrust for the remaining frame time.
    const toNeutral = error * (-alignment / (targetSpeedSq - alignment));
    const brakingTime = Math.min(seconds, toNeutral / params.precisionBrake);
    maxChange = params.precisionBrake * brakingTime + thrust * (seconds - brakingTime);
  } else if (precision && state.vx ** 2 + state.vy ** 2 > targetSpeedSq) {
    maxChange = params.precisionBrake * seconds;
  }

  let vx = desiredVx;
  let vy = desiredVy;
  if (error > maxChange) {
    vx = state.vx + (errorX / error) * maxChange;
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
