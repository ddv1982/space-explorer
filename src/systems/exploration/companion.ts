import { framedRoad, lens } from './framing';
import { longitude } from './survey';
import type { Rover } from './rover';

// The stretch of road one glide has to clear, ahead of the pilot and a little behind.
const route = [-260, -60, 160, 380, 600];
/** Room between the pilot and the lowest wingbeat. */
const clearance = 74;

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
  // Height of the glide over the frame, and how fast it is changing.
  private lane = 0;
  private climb = 0;
  private hover = 0;
  private way = 0;
  private readonly response: number;

  constructor(
    private readonly rover: Rover,
    readonly beat: number,
    private readonly index: number
  ) {
    this.response = (3 + Math.min(2, beat) * 2) / (1 + index * 0.1);
    this.cycles = index * 0.27;
  }

  /**
   * World height of a calm glide past the pilot. An animal reads the whole hill,
   * not the bumps on it. The picture follows part of every bump, so the glide is
   * kept in the frame of the picture, where the pilot sees it.
   */
  glide(dt: number, fresh: boolean) {
    const { rover } = this;
    const frame = lens(rover);
    let target = 0;
    for (const ahead of route) target += framedRoad(rover, longitude(rover.x + ahead * rover.direction)) / route.length;
    // Flying machines choose their own height. A jump on wheels is not a climb.
    if (rover.spec.lift) target += Math.min(110, rover.y - rover.wheels[1]);
    if (fresh) {
      this.lane = target;
      this.climb = 0;
    } else if (dt) {
      // Critically damped: it leans into a climb and never overshoots.
      const pull = 0.7;
      this.climb += ((target - this.lane) * pull * pull - 2 * pull * this.climb) * dt;
      this.lane += this.climb * dt;
    }
    return frame + this.lane;
  }

  /** A pilot who jumps or flies into the flock is let through: it makes way at once and drifts back at leisure. */
  above(y: number, dt: number, fresh: boolean) {
    const need = Math.max(0, this.rover.y + clearance - y);
    this.way += (need - this.way) * (fresh ? 1 : 1 - Math.exp(-dt * (need > this.way ? 7 : 1.2)));
    return y + this.way;
  }

  step(dt: number, guide: number, altitude: number, phase: number, fresh: boolean, escort = false) {
    const { speed, direction, travel } = this.rover;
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
    const level = this.glide(dt, fresh);
    this.hover = fresh ? altitude : this.hover + (altitude - this.hover) * ease;
    this.y = this.above(level + this.hover + this.lift, dt, fresh);

    const turn = this.facing - this.bank;
    this.bank += turn * ease;
    this.cycles += dt * this.beat * (0.78 + Math.min(0.9, Math.abs(lag) / 80 + Math.abs(turn) * 0.3));
  }
}
