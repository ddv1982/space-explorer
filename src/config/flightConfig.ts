import type { FlightParams } from '../systems/flight/flightModel';

// Original v1.22.0 thrust takes 1 s to reach cruise, then coasts 800 px over 2 s.
export const FLIGHT_CONFIG: FlightParams = {
  maxSpeed: 800,
  acceleration: 800,
  drag: 400,
  precisionBrake: 3200,
  bankFullSpeed: 480,
  bankResponseMs: 120,
};
