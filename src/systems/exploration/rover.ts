import { WonderMotion } from './wonderMotion';
import { axleMargin, LocalForces, gravityAt, vault, depth, roll } from './forces';
import { trails } from '@/config/trails';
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
  previousX = 0;
  y = 0;
  speed = 0;
  travel = 0;
  get rotation() {
    return this.travel / 12.5;
  }
  private readonly deck?: [number, number];
  get bridge() {
    // Include both axles on the approach so the leading wheel meets the ramp.
    return !!this.deck && this.x >= this.deck[0] - axleMargin && this.x <= this.deck[1] + axleMargin;
  }
  coasting = false;
  boosting = false;
  braking = false;
  readonly wonder: WonderMotion;
  private readonly forces = new LocalForces();
  get current() {
    return this.forces.flow;
  }
  inverted = false;
  underpass = false;
  get turn() {
    return this.world.event === 'gravity' && depth(this.world, this.x) > 0
      ? roll(this.y, this.inverted, this.wheels[1])
      : 0;
  }
  get airborne() {
    return !this.spec.lift && this.y > this.wheels[1] + 8;
  }
  private charged = false;
  private release = 0;
  private airtime = 0;
  private clean = false;
  // Release from a boost. Flight and skimming need a sustained low glide.
  // Nomad can also earn it by levelling off before a soft touchdown.
  skill(dt: number) {
    const speed = Math.abs(this.speed);
    if (this.boosting && speed > this.cruiseSpeed * 1.1) this.charged = true;
    const held =
      this.world.vehicle === 'Atlas'
        ? this.braking && speed < 2
        : this.coasting && speed > 20 && (this.world.vehicle !== 'Flight' || this.altitude < 8);
    this.release = this.charged && held ? this.release + dt : 0;
    const success = this.clean || this.release >= (this.world.vehicle === 'Atlas' ? 0.1 : 0.32);
    const landed = this.clean;
    this.clean = false;
    if (success || (speed < 2 && !held)) this.charged = false;
    if (!success) return;
    if (landed) return 'Soft landing';
    return this.spec.skill;
  }
  get movingDeck() {
    return this.bridge && (this.world.event === 'clock' || this.world.event === 'sails');
  }
  platform(x: number) {
    return this.world.event === 'windows' ? 0 : platformHeight(x, this.wonder);
  }
  surface(x: number) {
    const ground = terrain(this.world, x) + (this.wonder.wave[1] ? this.wonder.height(x) : 0);
    if (!this.deck || x < this.deck[0] || x > this.deck[1]) return ground;
    return ground + deckHeight(this.world, x) + this.platform(x);
  }
  impact = 0;
  // Wheel impulses drive the sprung body only. Steering, collision height,
  // jump scoring and signed distance are independent of visual travel.
  private readonly springs = [0, 0, 0];
  private readonly rates = [0, 0, 0];
  private rebound(h: number, crawler: boolean, accel: number) {
    const k = crawler ? 54 : 67;
    for (let i = 0; i < 3; i++) {
      const load = Math.max(-4, Math.min(4, accel * this.axles[i] * 0.00011));
      const crest = this.wheels[i] - this.wheels[1] - (this.axles[i] * (this.wheels[2] - this.wheels[0])) / 64;
      const target = (this.airborne ? 2 : 0) + load - Math.min(3, Math.max(-3, crest));
      this.rates[i] += ((target - this.springs[i]) * k - this.rates[i] * (crawler ? 14 : 11)) * h;
      this.springs[i] = Math.max(-8, Math.min(5, this.springs[i] + this.rates[i] * h));
    }
  }
  get pitch() {
    return (this.springs[2] - this.springs[0]) / 64;
  }

  private pan = 0;
  private updraft = 0;
  get lookAhead() {
    return this.pan;
  }
  get suspension() {
    return (this.springs[0] + this.springs[1] + this.springs[2]) / 3;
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
    this.wonder = new WonderMotion(world, landing);
    const plan = trails[world.event];
    if (plan.path === 'bridge') this.deck = plan.span;
    this.spec = vehicles[world.vehicle];
    this.relocate(landing);
  }
  relocate(x: number) {
    this.charged = this.clean = false;
    this.release = this.airtime = this.forces.flow = 0;
    this.previousX = this.x = longitude(x);
    this.inverted = this.world.event === 'gravity' && gravityAt(this.x) < 0;
    this.underpass = false;
    this.wonder.reset();
    this.lastX = NaN;
    this.impact = 0;
    this.springs.fill(0);
    this.rates.fill(0);
    this.speed = this.vertical = this.altitude = this.pan = this.updraft = 0;
    this.y = this.floor() + this.spec.lift;
    // Stand on the slope from the first frame, with every wheel in its arch.
    this.tilt = this.spec.lift ? 0 : Math.atan((this.wheels[2] - this.wheels[0]) / 64);
  }
  private lastX = NaN;
  private lastBridge = false;
  private floor() {
    if (this.movingDeck || this.wonder.wave[1] || this.lastX !== this.x || this.lastBridge !== this.bridge) {
      this.lastX = this.x;
      this.lastBridge = this.bridge;
      for (let i = 0; i < 3; i++) this.wheels[i] = this.surface(this.x + this.axles[i]);
    }
    return (this.wheels[0] + 2 * this.wheels[1] + this.wheels[2]) / 4;
  }
  get listening() {
    return this.coasting || Math.abs(this.speed) < this.cruiseSpeed * 0.6;
  }
  get scanRange() {
    return 155 + this.kit.Resonance * 14;
  }
  get cruiseSpeed() {
    const field = this.world.event === 'gravity' ? Math.min(1, Math.max(0, depth(this.world, this.x) / 470)) : 0;
    return this.spec.speed * (1 + 0.035 * this.kit.Circuits) * (1 - 0.25 * field);
  }
  step(dt: number, input: Steering, weather = 0, hour = 12) {
    this.previousX = this.x;
    this.braking = input.brake;
    this.boosting = input.boost && !input.brake;
    const { vehicle, event } = this.world;
    const crawler = vehicle === 'Atlas';
    this.coasting = !input.drive && !input.brake && !input.boost;
    const field = this.forces;
    // Limit acceleration steps on slow frames, including a return from a hidden tab.
    for (let left = Math.min(dt, 0.1); left > 0; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120);
      field.sample(
        this.world,
        this.x,
        hour,
        weather,
        this.coasting,
        this.speed,
        input.brake,
        this.y - this.wheels[1],
        this.vertical,
        this.wonder.tide
      );
      const cruise = this.cruiseSpeed;
      const { spec, kit } = this;
      this.impact = Math.max(0, this.impact - h * 3.4);
      const gradient = (this.wheels[2] - this.wheels[0]) / 64;
      const downhill = spec.lift ? 0 : Math.min(0.19, Math.max(0, -input.drive * gradient * 0.36));
      const assistance = (spec.lift ? 0.07 : 0.13) * this.current * input.drive;
      const limit = cruise * (assistance + (input.boost ? 1.52 + kit.Solarite * 0.06 : 1) + downhill);
      const airborne = this.airborne;
      // Coasting carries more momentum on ice. Braking and reversing
      // retain their full response, and an airborne wheel cannot push harder.
      const rolling = this.coasting ? 0.48 * field.drag : 1;
      const traction = input.brake
        ? 1
        : this.world.grip * rolling * (airborne ? 0.62 : crawler ? 0.82 + Math.min(0.26, Math.abs(gradient)) : 1);
      const accel =
        spec.acceleration * traction * (1 + kit.Titanium * 0.075) * (input.brake ? 2.8 + kit.Cryonite * 0.28 : 1);
      const change = (input.brake ? 0 : input.drive * limit) - this.speed;
      const delta = Math.max(-accel * h, Math.min(accel * h, change));
      this.speed += delta;
      this.pan += (Math.max(-1, Math.min(1, (this.speed + (delta / h) * 0.06) / cruise)) - this.pan) * h * 3.3;
      if (Math.abs(this.speed) > 1) this.direction = Math.sign(this.speed);
      const distance = this.speed * h;
      this.travel += distance;
      this.x = longitude(this.x + distance);
      if (event === 'gravity') {
        // Boost from the central hang to follow the lower arc beneath
        // the island. Brake or round the far tip to rejoin.
        const radius = Math.abs(this.x - this.wonder.centre);
        this.underpass =
          this.boosting && (this.underpass ? radius < 850 : radius < 610 && this.y > 136 && !!this.wonder.balance);
      }
      this.wonder.step(
        h,
        this.x,
        this.speed,
        this.coasting,
        input.brake,
        this.altitude + (event === 'garden' ? this.updraft * 0.58 : 0),
        hour,
        weather
      );
      const floor = this.floor();
      const grade = (this.wheels[2] - this.wheels[0]) / 64;
      const slope = Math.atan(grade);
      if (this.world.vehicle === 'Flight') {
        // Follow the rising face of a ridge on the wing. Diving always
        // overcomes a thermal, even when crossing it at full thrust.
        const thermal = Math.max(
          0,
          Math.min(event === 'garden' ? 126 : 56, gradient * this.speed * 0.42 + this.current * 12 + field.lift)
        );
        this.updraft += (thermal * (1 + Math.min(0, this.altitude) / 28) - this.updraft) * h * 2.5;
        this.altitude = Math.max(-28, Math.min(96, this.altitude + input.lift * 98 * h));
      }
      if (this.world.vehicle === 'Skimming') {
        const carve = input.brake
          ? -12
          : (input.boost ? Math.min(20, Math.abs(this.speed) * 0.05) : 0) +
            this.current * Math.min(6, Math.abs(this.speed) * 0.05);
        this.altitude += (carve + field.lift - this.altitude) * (1 - Math.exp(-h * 7));
      }
      const hover = spec.lift
        ? Math.max(4, spec.lift + Math.min(event === 'garden' ? 204 : 108, this.altitude + this.updraft))
        : 0;
      if (hover) {
        this.vertical += ((floor + hover - this.y) * 55 - this.vertical * 11) * h;
      } else {
        // A rolling chassis pitches over a crest. Braking in flight damps
        // the pitch without modifying the landing target or gravity.
        let pull = this.world.gravity * field.weight;
        if (event === 'gravity') {
          // Coasting catches a crossing near the midplane. A second
          // weightless pocket opens over the central roofs in either direction.
          if (
            this.wonder.balance &&
            depth(this.world, this.x) > 540 &&
            (this.y > 100 || Math.abs(this.x - this.wonder.centre) < 620)
          ) {
            pull = (this.y - vault / 2) * 15 + this.vertical * 8;
          } else pull *= (this.underpass ? 1.65 : gravityAt(this.x)) * (this.inverted ? -1 : 1);
        }
        this.vertical -= pull * h;
        this.rebound(h, crawler, delta / h);
      }
      this.y += this.vertical * h;
      // Integrate in the local wheel frame. Crossing the midplane changes
      // coordinates, preserving world position and signed momentum.
      if (event === 'gravity' && this.y > vault / 2 && (this.inverted || depth(this.world, this.x) > 160)) {
        this.inverted = !this.inverted;
        this.y = vault - this.y;
        this.vertical = -this.vertical;
        this.tilt = -this.tilt;
      }
      if (!hover && this.y > floor + 4) this.airtime += h;
      if (this.y <= floor) {
        if (event === 'choir' && this.airtime > 0.16 && depth(this.world, this.x) > 0) this.wonder.chime = 1;
        if (vehicle === 'Nomad' && this.airtime > 0.16 && Math.abs(this.tilt - slope) < 0.22 && this.vertical > -150)
          this.clean = true;
        this.airtime = 0;
        const closing = this.speed * grade - this.vertical;
        if (closing > 55 && !hover) {
          this.impact = Math.min(1, closing / 185);
          for (let i = 0; i < 3; i++) {
            const bias = Math.min(1.35, Math.max(0.65, 1 + (slope - this.tilt) * this.axles[i] * 0.05));
            this.rates[i] = -Math.min(92, closing * (crawler ? 0.3 : 0.41) * bias);
          }
        }
        this.y = floor;
        // Preserve the vertical speed gained on a ramp when the front
        // wheels leave the lip under boost. Never launch from level ground.
        const launch = input.boost && !input.brake && !this.bridge ? (crawler ? 1.03 : 1.15) : 1;
        this.vertical = Math.min(event === 'gravity' ? 124 : input.boost ? 196 : 165, this.speed * grade * launch);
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
