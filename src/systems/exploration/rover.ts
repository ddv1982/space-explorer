import { vehicles, type Surface } from '@/config/surfaces';
import { longitude, type cargo } from './survey';
import { terrain, deckHeight, platformHeight } from './terrain';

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
  travel = 0;
  get rotation() {
    return this.travel / 12.5;
  }
  bridge = false;
  coasting = false;
  get movingDeck() {
    return this.bridge && this.world.event === 'clock';
  }
  platform(x: number) {
    return this.movingDeck ? platformHeight(x, this.liftTime) : 0;
  }
  surface(x: number) {
    return terrain(this.world, x) + (this.bridge ? deckHeight(this.world, x) + this.platform(x) : 0);
  }
  impact = 0;
  private liftTime = 0;
  private slip = 0;
  private pan = 0;
  private updraft = 0;
  get lookAhead() {
    return this.pan;
  }
  get grip() {
    if (this.world.vehicle === 'Skimming') return this.world.event === 'leviathan' ? 0.47 : 0.56;
    if (this.world.event === 'beacon' || this.world.event === 'embers') return 0.84;
    if (this.world.event === 'shoal' || this.world.event === 'garden') return 0.93;
    return 1;
  }
  private compression = 0;
  get suspension() {
    return this.compression;
  }
  vertical = 0;
  tilt = 0;
  direction = 1;
  altitude = 0;
  readonly spec;
  readonly axles = [-32, 0, 32];
  readonly wheels = [0, 0, 0];
  constructor(
    readonly world: Surface,
    public kit: ReturnType<typeof cargo>,
    readonly landing = 0
  ) {
    this.spec = vehicles[world.vehicle];
    this.relocate(landing);
  }
  relocate(x: number) {
    this.x = longitude(x);
    this.impact = this.compression = this.slip = 0;
    this.speed = this.vertical = this.altitude = this.tilt = this.pan = this.updraft = 0;
    this.y = this.floor() + this.spec.lift;
  }
  private lastX = NaN;
  private lastBridge = false;
  private floor() {
    if (this.movingDeck || this.lastX !== this.x || this.lastBridge !== this.bridge) {
      this.lastX = this.x;
      this.lastBridge = this.bridge;
      for (let i = 0; i < 3; i++) this.wheels[i] = this.surface(this.x + this.axles[i]);
    }
    return (this.wheels[0] + 2 * this.wheels[1] + this.wheels[2]) / 4;
  }
  get scanRange() {
    return 155 + this.kit.Resonance * 14;
  }
  get cruiseSpeed() {
    return this.spec.speed * (1 + 0.035 * this.kit.Circuits);
  }
  step(dt: number, input: Steering, float = false) {
    this.coasting = !input.drive && !input.brake && !input.boost;
    // Limit acceleration steps on slow frames, including a return from a hidden tab.
    for (let left = Math.min(dt, 0.1); left > 0; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120);
      const { spec, kit } = this;
      this.impact = Math.max(0, this.impact - h * 3.4);
      if (this.movingDeck) this.liftTime += h;
      const gradient = (this.wheels[2] - this.wheels[0]) / 64;
      const downhill = spec.lift ? 0 : Math.min(0.19, Math.max(0, -input.drive * gradient * 0.36));
      const limit = this.cruiseSpeed * ((input.boost ? 1.52 + kit.Solarite * 0.06 : 1) + downhill);
      const airborne = !spec.lift && this.y > this.wheels[1] + 8;
      // Coasting carries more momentum on ice. Braking and reversing
      // retain their full response, and an airborne wheel cannot push harder.
      const rolling = this.coasting ? (this.world.event === 'leviathan' ? 0.26 : 0.48) : 1;
      const traction = input.brake ? 1 : this.grip * rolling * (airborne ? 0.62 : 1);
      const accel =
        spec.acceleration * traction * (1 + kit.Titanium * 0.075) * (input.brake ? 2.8 + kit.Cryonite * 0.28 : 1);
      const change = (input.brake ? 0 : input.drive * limit) - this.speed;
      const delta = Math.max(-accel * h, Math.min(accel * h, change));
      this.speed += delta;
      this.pan += (Math.max(-1, Math.min(1, this.speed / this.cruiseSpeed)) - this.pan) * h * 3.3;
      if (Math.abs(this.speed) > 1) this.direction = Math.sign(this.speed);
      const distance = this.speed * h;
      this.travel += distance;
      this.x = longitude(this.x + distance);
      const floor = this.floor();
      const slope = Math.atan2(this.wheels[2] - this.wheels[0], 64);
      if (this.world.vehicle === 'Flight') {
        // Follow the rising face of a ridge on the wing. Diving always
        // overcomes a thermal, even when crossing it at full thrust.
        const thermal = Math.max(0, Math.min(32, gradient * this.speed * 0.42));
        this.updraft += (thermal - this.updraft) * h * 2.5;
        this.altitude = Math.max(-28, Math.min(96, this.altitude + input.lift * 98 * h));
      }
      if (this.world.vehicle === 'Skimming') {
        const carve = input.brake ? -12 : input.boost ? Math.min(20, Math.abs(this.speed) * 0.05) : 0;
        this.altitude += (carve - this.altitude) * (1 - Math.exp(-h * 7));
      }
      const hover = spec.lift + Math.min(96, this.altitude + this.updraft) + (float ? 85 : 0);
      if (hover) {
        this.vertical += ((floor + hover - this.y) * 55 - this.vertical * 11) * h;
      } else {
        // A rolling chassis pitches over a crest. Braking in flight damps
        // the pitch without modifying the landing target or gravity.
        this.vertical -= this.world.gravity * h;
        this.slip -= (this.compression * 132 + this.slip * 14) * h;
        this.compression += this.slip * h;
      }
      this.y += this.vertical * h;
      if (this.y <= floor) {
        if (this.vertical < -55 && !hover) {
          this.impact = Math.min(1, -this.vertical / 185);
          this.slip = Math.max(-82, this.vertical * 0.38);
        }
        this.y = floor;
        // Preserve the vertical speed gained on a ramp when the front
        // wheels leave the lip under boost. Never launch from level ground.
        const launch = input.boost && !input.brake && !this.bridge ? 1.09 : 1;
        this.vertical = Math.min(input.boost ? 196 : 165, this.speed * Math.tan(slope) * launch);
      }
      const target = hover
        ? this.vertical * 0.0014 + (delta / h) * (spec.lift ? this.direction : 1) * 0.00023
        : (this.y > floor + 6
            ? input.brake
              ? 0
              : Math.atan2(this.vertical, Math.max(90, Math.abs(this.speed))) * this.direction * 0.31 +
                input.drive * 0.12
            : slope) +
          (delta / h) * 0.00009;
      this.tilt += (target - this.tilt) * (1 - Math.exp(-h * 12));
    }
  }
}
