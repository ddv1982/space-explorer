import type { FlightParams } from '../systems/flight/flightModel';

// Classic inertial feel: 500 ms to 800 px/s cruise, then a 2 s glide (800 px before frame rounding).
export const FLIGHT_CONFIG: FlightParams = {
  maxSpeed: 800,
  acceleration: 1600,
  drag: 400,
  precisionAcceleration: 750,
  precisionBrake: 3200,
  bankFullSpeed: 480,
  bankResponseMs: 120,
};

// Tap Shift for a short approach at 30% cruise. Ramp up over 320 ms and stop within 9 px.
export const PRECISION_FLIGHT = { durationMs: 5000, speed: FLIGHT_CONFIG.maxSpeed * 0.3 };
