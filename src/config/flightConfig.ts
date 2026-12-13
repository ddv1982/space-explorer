import type { FlightParams } from '../systems/flight/flightModel';

// Classic inertial feel: 500 ms to 800 px/s cruise, then a 2 s glide (800 px before frame rounding).
export const FLIGHT_CONFIG: FlightParams = {
  maxSpeed: 800,
  acceleration: 1600,
  drag: 400,
  precisionBrake: 3200,
  bankFullSpeed: 480,
  bankResponseMs: 120,
};
