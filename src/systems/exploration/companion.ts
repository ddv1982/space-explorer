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
  private pace = 0;
  private idle = 0;
  private readonly response: number;

  constructor(
    private readonly rover: Rover,
    readonly beat: number,
    index: number
  ) {
    this.response = (3 + Math.min(2, beat) * 2) / (1 + index * 0.1);
    this.cycles = index * 0.27;
  }

  step(dt: number, guide: number, altitude: number, phase: number, fresh: boolean) {
    const { speed, direction, y } = this.rover;
    const moving = Math.abs(speed) > 1;
    const ease = fresh ? 1 : 1 - Math.exp(-this.response * dt);
    if (fresh) {
      this.pace = speed;
      this.idle = 0;
      this.bank = this.facing = moving ? direction : guide || direction;
    }
    // A burst opens a gap. Braking lets the animal glide past.
    this.pace += (speed - this.pace) * (1 - Math.exp(-this.response * dt * 0.35));
    const lag = (speed - this.pace) * 0.45;
    this.idle = moving ? 0 : this.idle + dt * this.response * 0.35;
    const orbit = Math.sin(this.idle);
    // Keep the guide on the bearing side even when following the pilot away.
    const target = guide ? guide * (136 + 38 * orbit) : -direction * 96 * Math.cos(this.idle);
    let dx = (target + 14 * Math.sin(phase) - lag - this.x) * ease;
    // On a reversal let the pilot pass underneath before crossing to the other side.
    if (!fresh && moving && dx * direction < 0) dx = direction * Math.max(dx * direction, -Math.abs(speed) * dt * 0.9);
    this.x += dx;
    const lift = guide ? 19 * (1 - Math.cos(this.idle)) : 22 * orbit;
    this.lift += (lift - this.lift) * ease;
    // Follow a jump in a shallower arc and bank away from a hard landing.
    const bounce = this.rover.airborne ? Math.max(0, y - this.rover.wheels[1]) * 0.38 : 0;
    this.y += (y + altitude + lift - bounce + this.rover.impact * 23 - this.y) * ease;
    if (!dt) return;

    if (moving) this.facing = direction;
    else if (this.idle > 0.18 && Math.abs(dx) > dt * 8) this.facing = Math.sign(dx);
    const turn = this.facing - this.bank;
    this.bank += turn * ease;
    this.cycles += dt * this.beat * (0.78 + Math.min(0.9, Math.abs(lag) / 80 + Math.abs(turn) * 0.3));
  }
}
