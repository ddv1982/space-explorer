import { vehicles, type Surface } from '@/config/surfaces';
import { extent, type cargo } from './survey';

export const tileWidth = 2048;
export function terrain(world: Surface, x: number) {
  const phase = (x * Math.PI * 2) / tileWidth;
  return (
    (world.vehicle === 'Skimming' ? 0.28 : 1) *
    world.relief *
    (48 * Math.sin(phase * 2) + 18 * Math.sin(phase * 5 + world.gravity) + 5 * Math.cos(phase * 11))
  );
}

export interface Steering {
  drive: number;
  brake: boolean;
  boost: boolean;
  lift: number;
}

/** All distances are independent of the window. Positive y is up. Wheels follow
 * three ground contacts while the body retains momentum over the crest. */
export class Rover {
  x = 0;
  y = 0;
  speed = 0;
  vertical = 0;
  tilt = 0;
  direction = 1;
  altitude = 0;
  readonly spec;
  readonly axles = [-32, 0, 32];
  readonly wheels = [0, 0, 0];
  constructor(
    readonly world: Surface,
    public kit: ReturnType<typeof cargo>
  ) {
    this.spec = vehicles[world.vehicle];
    this.y = this.floor() + this.spec.lift;
  }
  private floor() {
    for (let i = 0; i < 3; i++) this.wheels[i] = terrain(this.world, this.x + this.axles[i]);
    return (this.wheels[0] + 2 * this.wheels[1] + this.wheels[2]) / 4;
  }
  step(dt: number, input: Steering, float = false) {
    // Limit acceleration steps on slow frames, including a return from a hidden tab.
    for (let left = Math.min(dt, 0.1); left > 0; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120);
      const { spec, kit } = this;
      const limit = spec.speed * (1 + 0.035 * kit.Circuits) * (input.boost ? 1.52 + kit.Solarite * 0.06 : 1);
      const accel = spec.acceleration * (1 + kit.Titanium * 0.075) * (input.brake ? 2.8 + kit.Cryonite * 0.28 : 1);
      const change = (input.brake ? 0 : input.drive * limit) - this.speed;
      this.speed += Math.max(-accel * h, Math.min(accel * h, change));
      if (Math.abs(this.speed) > 1) this.direction = Math.sign(this.speed);
      this.x += this.speed * h;
      if (this.x < -3000 || this.x > extent) {
        this.x = Math.min(extent, Math.max(-3000, this.x));
        this.speed = 0;
      }
      const floor = this.floor();
      const slope = Math.atan2(this.wheels[2] - this.wheels[0], 64);
      if (this.world.vehicle === 'Flight')
        this.altitude = Math.max(-28, Math.min(96, this.altitude + input.lift * h * 98));
      const hover = spec.lift + this.altitude + (float ? 85 : 0);
      if (hover) {
        this.vertical += ((floor + hover - this.y) * 55 - this.vertical * 11) * h;
      } else this.vertical -= this.world.gravity * h;
      this.y += this.vertical * h;
      if (this.y <= floor) {
        this.y = floor;
        this.vertical = Math.min(175, this.speed * Math.tan(slope));
      }
      const target = hover ? this.vertical * 0.0014 : this.y > floor + 6 ? slope * 0.25 : slope;
      this.tilt += (target - this.tilt) * (1 - Math.exp(-h * 12));
    }
  }
}
