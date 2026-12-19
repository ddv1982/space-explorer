import { ease } from '../../flight/passage';

export const plateCentres = [2025, 2195, 2365, 4285, 4455, 4625];

// Lower onto the continuous bearer, then lock over the next 36 units.
// This leaves 188 - 85 (half plate) - 32 (front axle) = 71 units clear.
export function plateLift(x: number, roverX: number) {
  return 80 * ease((Math.abs(x - roverX) - 224) / 174);
}
export function plateLock(x: number, roverX: number) {
  return ease((224 - Math.abs(x - roverX)) / 36);
}
