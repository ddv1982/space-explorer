import { describe, expect, test } from 'bun:test';
import { FLIGHT_CONFIG } from '../src/config/flightConfig';
import { edgePressure, keyboardDesiredVelocity, stepFlight, type FlightState } from '../src/systems/flight/flightModel';
import { dragDesiredVelocity } from '../src/systems/input/relativeDrag';

const REST: FlightState = { vx: 0, vy: 0, bank: 0 };
const MAX = FLIGHT_CONFIG.maxSpeed;

function run(
  state: FlightState,
  desiredVx: number,
  desiredVy: number,
  durationMs: number,
  dtMs: number
): { state: FlightState; distanceX: number } {
  let current = state;
  let distanceX = 0;
  const steps = Math.round(durationMs / dtMs);
  for (let i = 0; i < steps; i++) {
    current = stepFlight(current, desiredVx, desiredVy, dtMs, FLIGHT_CONFIG);
    distanceX += (current.vx * dtMs) / 1000;
  }
  return { state: current, distanceX };
}

describe('flightModel (inertial handling)', () => {
  test('responds on the first frame and takes 500 ms to reach cruise speed', () => {
    const first = stepFlight(REST, MAX, 0, 16, FLIGHT_CONFIG);
    expect(first.vx).toBeCloseTo(25.6);
    expect(first.bank).toBeGreaterThan(0);
    expect(first.bank).toBeLessThan(first.vx / FLIGHT_CONFIG.bankFullSpeed);
    expect(run(REST, MAX, 0, 400, 10).state.vx).toBeCloseTo(640);
    expect(run(REST, MAX, 0, 500, 10).state.vx).toBe(MAX);
  });

  test('coasts for 2 s on release', () => {
    const cruise = { vx: MAX, vy: 0, bank: 1 };
    const halfway = stepFlight(cruise, 0, 0, 1000, FLIGHT_CONFIG);
    expect(halfway.vx).toBe(400);
    expect(stepFlight(halfway, 0, 0, 1000, FLIGHT_CONFIG).vx).toBe(0);
  });

  test('reverses smoothly at normal thrust', () => {
    const cruise = { vx: MAX, vy: 0, bank: 1 };
    expect(stepFlight(cruise, -MAX, 0, 250, FLIGHT_CONFIG).vx).toBeCloseTo(400);
    expect(stepFlight(cruise, -MAX, 0, 500, FLIGHT_CONFIG).vx).toBeCloseTo(0);
    expect(run(cruise, -MAX, 0, 1000, 1000 / 60).state.vx).toBeCloseTo(-MAX);
  });

  test('preserves diagonal symmetry and does not boost perpendicular turns', () => {
    const speed = MAX * Math.SQRT1_2;
    const reversed = stepFlight({ vx: speed, vy: speed, bank: 1 }, -speed, -speed, 250, FLIGHT_CONFIG);
    expect(reversed.vx).toBeCloseTo(400 * Math.SQRT1_2);
    expect(reversed.vy).toBeCloseTo(reversed.vx);
    const turn = stepFlight({ vx: MAX, vy: 0, bank: 1 }, 0, MAX, 100, FLIGHT_CONFIG);
    expect(Math.hypot(turn.vx - MAX, turn.vy)).toBeCloseTo(160);
  });

  test('is frame-rate independent', () => {
    const results = [1000 / 120, 1000 / 60, 1000 / 30].map((dt) => {
      const accelerate = run(REST, MAX, 0, 500, dt);
      const release = run(accelerate.state, 0, 0, 500, dt);
      return { vx: release.state.vx, distance: accelerate.distanceX + release.distanceX };
    });
    const reference = results[1]!;
    for (const result of results) {
      expect(Math.abs(result.distance - reference.distance) / reference.distance).toBeLessThan(0.02);
      expect(Math.abs(result.vx - reference.vx)).toBeLessThan(1);
    }
  });

  test('zero, negative, or NaN delta returns an equal state', () => {
    const state: FlightState = { vx: 120, vy: -40, bank: 0.3 };
    for (const dt of [0, -5, Number.NaN]) {
      expect(stepFlight(state, 480, 0, dt, FLIGHT_CONFIG)).toEqual(state);
    }
  });

  test('never exceeds maxSpeed in magnitude, including diagonals', () => {
    const { state } = run(REST, 10000, 10000, 3000, 1000 / 60);
    expect(Math.hypot(state.vx, state.vy)).toBeLessThanOrEqual(MAX + 1e-6);
  });

  test('bank follows lateral velocity and settles after the ship stops', () => {
    const banked = run(REST, MAX, 0, 1000, 1000 / 60).state;
    expect(banked.bank).toBeGreaterThan(0.95);
    expect(banked.bank).toBeLessThanOrEqual(1);
    const settled = run(banked, 0, 0, 2800, 1000 / 60).state;
    expect(Math.abs(settled.bank)).toBeLessThan(0.05);
  });

  test('a drag pilot trails the finger and settles on it without a large overshoot', () => {
    let state = REST;
    let x = 0;
    let peak = 0;
    const dt = 1000 / 60;
    for (let i = 0; i < 240; i++) {
      const desired = dragDesiredVelocity(x, 0, 300, 0, MAX);
      state = stepFlight(state, desired.vx, 0, dt, FLIGHT_CONFIG);
      x += (state.vx * dt) / 1000;
      peak = Math.max(peak, x);
      if (i === 15) expect(x).toBeLessThan(120); // still trailing a quarter second in
    }
    expect(peak).toBeLessThan(306);
    expect(Math.abs(x - 300)).toBeLessThan(2);
  });

  test('held steering slows to rest on both panoramic edges without blocking a turn back', () => {
    for (const direction of [-1, 1]) {
      for (const hz of [30, 60, 120]) {
        const dt = 1000 / hz;
        let x = direction > 0 ? 1100 : 180;
        let state = { vx: direction * MAX, vy: 0, bank: direction };
        expect(edgePressure(x, 1280, 80)).toBe(0);
        const steer = (vx: number) =>
          stepFlight(state, vx, 0, dt, FLIGHT_CONFIG, FLIGHT_CONFIG.drag, edgePressure(x, 1280, 80));
        let slowingFrames = 0;
        for (let frame = 0; frame < hz; frame++) {
          const next = steer(direction * MAX);
          if (Math.abs(next.vx) < Math.abs(state.vx)) slowingFrames++;
          expect(Math.abs(next.vx)).toBeLessThanOrEqual(Math.abs(state.vx));
          state = next;
          x += state.vx / hz;
        }
        expect(slowingFrames).toBeGreaterThan(5);
        expect(Math.abs(state.vx)).toBe(0);
        expect(Math.abs(state.bank)).toBeLessThan(0.01);
        expect(Math.min(x, 1280 - x) + 80).toBeGreaterThanOrEqual(18);
        expect(Math.min(x, 1280 - x) + 80).toBeLessThan(19);
        const reverse = steer(-direction * MAX);
        expect(reverse.vx).toBeCloseTo((-direction * FLIGHT_CONFIG.acceleration) / hz);
      }
    }
  });

  test('edge braking limits outward coast and preserves vertical steering', () => {
    expect(edgePressure(1262, 1280, 0)).toBe(0);
    expect(edgePressure(1222, 1280, 80)).toBe(0);
    expect(edgePressure(1262, 1280, 80)).toBeCloseTo(1 / 9);
    const pressure = edgePressure(1342, 1280, 80);
    const coast = stepFlight({ vx: MAX, vy: 0, bank: 1 }, 0, 0, 16, FLIGHT_CONFIG, FLIGHT_CONFIG.drag, pressure);
    expect(coast.vx).toBe(0);
    const diagonal = stepFlight(REST, 500, -500, 16, FLIGHT_CONFIG, FLIGHT_CONFIG.drag, pressure);
    expect(diagonal.vx).toBe(0);
    expect(diagonal.vy).toBeCloseTo(-25.6);
  });

  test('keyboardDesiredVelocity normalizes diagonals', () => {
    const diagonal = keyboardDesiredVelocity(1, -1, 480);
    expect(Math.hypot(diagonal.vx, diagonal.vy)).toBeCloseTo(480, 6);
    expect(keyboardDesiredVelocity(0, 0, 480)).toEqual({ vx: 0, vy: 0 });
    expect(keyboardDesiredVelocity(-1, 0, 480)).toEqual({ vx: -480, vy: 0 });
  });
});
