import type { FlightParams } from '../systems/flight/flightModel';

// A full-speed release travels about one hull length. Shift reduces keyboard thrust for precise dodges.
export const FLIGHT_CONFIG: FlightParams = {
  maxSpeed: 640,
  acceleration: 4800,
  drag: 4800,
  bankFullSpeed: 480,
  bankResponseMs: 85,
};
