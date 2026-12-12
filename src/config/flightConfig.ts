import type { FlightParams } from '../systems/flight/flightModel';

// 320 ms to cruise, then a 400 ms glide (128 px before frame rounding).
export const FLIGHT_CONFIG: FlightParams = {
  maxSpeed: 640,
  acceleration: 2000,
  drag: 1600,
  counterThrust: 3600,
  precisionBrake: 4800,
  bankFullSpeed: 480,
  bankResponseMs: 120,
};
