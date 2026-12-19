import type { Rover } from './rover';

// One pose per pooled animal. X is relative to the pilot, height is in
// terrain coordinates. Neither the camera pan nor longitude wrap is motion.
export class Companion {
  x = 0;
  y = 0;
  facing = 1;
  bank = 0;
  cycles = 0;
  lift = 0;
  opacity = 1;
  private departed?: number;
  private pace = 0;
  private idle = 0;
  private readonly response: number;

  constructor(
    private readonly rover: Rover,
    readonly beat: number,
    private readonly index: number
  ) {
    this.response = (3 + Math.min(2, beat) * 2) / (1 + index * 0.1);
    this.cycles = index * 0.27;
  }

  step(dt: number, guide: number, altitude: number, phase: number, fresh: boolean, escort = false) {
    const { speed, direction, y, travel } = this.rover;
    const moving = Math.abs(speed) > 1;
    // A departed animal stays away until the pilot travels or calls it.
    if (this.departed !== undefined) {
      if (!guide && !escort && Math.abs(travel - this.departed) < 120 + 28 * this.index) return;
      this.departed = undefined;
    }
    if (!dt && !fresh) return;
    if (moving || fresh || guide) this.facing = moving ? direction : guide || direction;
    const ease = fresh ? 1 : 1 - Math.exp(-this.response * dt);
    if (fresh) {
      this.pace = speed;
      this.idle = 0;
      this.bank = this.facing;
    }
    // A burst opens a gap. Braking lets the animal glide past.
    this.pace += (speed - this.pace) * (1 - Math.exp(-this.response * dt * 0.35));
    const lag = (speed - this.pace) * 0.45;
    // One fly-by after braking. Slower swimmers and larger creatures
    // peel away later, with a small stagger between flock members.
    this.idle = moving || guide || escort ? 0 : this.idle + dt;
    const pass = Math.max(0, this.idle - this.index * 0.15);
    const out = Math.max(0, pass - (1.7 - 0.35 * this.beat));
    if (out >= 1.3) {
      this.departed = travel;
      this.opacity = 0;
      return;
    }
    this.opacity = Math.min(1, this.opacity + dt * 2, (1.3 - out) * 1.25);
    const target = guide ? guide * 136 : this.facing * (pass * (116 + this.beat * 23) - 96);
    let dx = (target + 14 * Math.sin(phase) - lag - this.x) * ease;
    // When a guide expires ahead of the parked pilot, continue outwards.
    if (this.idle && dx * this.facing < 0) dx = 0;
    // On a reversal let the pilot pass underneath before crossing to the other side.
    if (!fresh && moving && dx * direction < 0) dx = direction * Math.max(dx * direction, -Math.abs(speed) * dt * 0.9);
    this.x += dx;
    const lift = this.rover.world.vehicle === 'Skimming' ? -out * 96 : pass * 14 + out * 80;
    this.lift += (lift - this.lift) * ease;
    // Follow a jump in a shallower arc and bank away from a hard landing.
    const bounce = this.rover.airborne ? Math.max(0, y - this.rover.wheels[1]) * 0.38 : 0;
    this.y += (y + altitude + lift - bounce + this.rover.impact * 23 - this.y) * ease;

    const turn = this.facing - this.bank;
    this.bank += turn * ease;
    this.cycles += dt * this.beat * (0.78 + Math.min(0.9, Math.abs(lag) / 80 + Math.abs(turn) * 0.3));
  }
}
