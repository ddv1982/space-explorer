import { ease } from '../flight/passage';

// Normalized choreography runs backwards on departure. The rover model
// stays parked while the animated chassis moves, so rollout earns no miles.
export const approachSeconds = 2;
export const landingSeconds = 12.4;
export const berth = 186;
export const touchdown = 0.65;
export const rampEnd = 105;
export function motion(t: number) {
  const down = ease((t - 0.05) / 0.6);
  const height = 1 - ease((t - 0.34) / 0.31);
  const door = ease((t - 0.67) / 0.054) * (1 - ease((t - 0.966) / 0.034));
  const ramp = ease((t - 0.71) / 0.055) * (1 - ease((t - 0.938) / 0.046));
  const roll = ease((t - 0.756) / 0.216);
  return {
    down,
    height,
    door,
    ramp,
    roll,
    gear: ease((t - 0.47) / 0.125),
    cloud: 1 - ease(Math.abs(t - 0.34) / 0.115),
    heat: ease(t / 0.125) * (1 - ease((t - 0.185) / 0.145)),
    wash: ease((t - 0.49) / 0.142) * (1 - ease((t - 0.65) / 0.088)),
  };
}
export function rampHeight(distance: number) {
  return 23 * Math.min(1, Math.max(0, (rampEnd - distance) / (rampEnd - 16)));
}
