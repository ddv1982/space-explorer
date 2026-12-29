import { undercarriage } from '@/config/undercarriage';
import type { ShipHullId } from '@/config/shipHulls';
import { offsetTo } from './survey';
import { ease } from '../flight/passage';
import type { Rover } from './rover';

export const approachSeconds = 5;
const landingSeconds = 17;
const contactSeconds = 11.5;
export const berth = 186;
export const pickupHeight = 145;
export const boardingSeconds = 9;
export const gearStart = 0.405;
export const gearDuration = 0.132;
export const touchdown = 0.57;
export const gearSeconds = (gearDuration * contactSeconds) / touchdown;
export const rampStart = -24;
export const rampEnd = 118;
export const rampOpen = 0.726;
export const rollStart = 0.768;
export const rollEnd = 0.935;
type Passage = 'arrival' | 'board' | 'pickup' | 'flyout' | 'parked';

// Spend the extra time in the air. Contact starts a separate mechanical clock for the ramp and rover.
export function landingBeat(seconds: number) {
  return seconds < contactSeconds
    ? touchdown * (seconds / contactSeconds)
    : touchdown + (1 - touchdown) * Math.min(1, (seconds - contactSeconds) / (landingSeconds - contactSeconds));
}

// A pose is sampled directly, including after a skip, resize or frame gap.
// Only mechanical parts retrace their movement. The world clock always advances.
export class Landing {
  readonly gear;
  readonly feet;
  readonly pad;
  readonly weight;
  private approach = 0;
  kind: Passage = 'arrival';
  progress = 0;
  height = 1;
  down = 0;
  extension = 0;
  door = 0;
  ramp = 0;
  roll = 0;
  spring = 0;
  heat = 0;
  cloud = 0;
  wash = 0;
  lift = 0;
  lower = 0;
  attach = 0;
  platform = 0;
  cut = false;
  constructor(
    readonly rover: Rover,
    hull: ShipHullId
  ) {
    const spec = undercarriage[hull];
    this.gear = spec;
    this.weight = spec.mass * Math.max(0.8, Math.min(1.2, rover.world.gravity / 300));
    this.pad = rover.surface(rover.landing);
    this.feet = [spec.front, spec.rear * 0.84].map((socket) => {
      // Keep the rear pad clear of the parked rover.
      const x = Math.min(111, socket + Math.sign(socket) * (34 + spec.mass * 6));
      const at = rover.landing - berth + x;
      const a = rover.surface(at - 17),
        b = rover.surface(at + 17);
      return { socket, x, rise: rover.surface(at) - this.pad, angle: Math.atan2(a - b, 34) };
    });
  }
  get pickup() {
    return this.kind === 'pickup';
  }
  get leaving() {
    return this.kind !== 'arrival' && this.kind !== 'parked';
  }
  get floor() {
    return this.pad + 36 + this.spring;
  }
  get distance() {
    return berth - (berth + 103) * (1 - this.roll);
  }
  // The same hinge and end point drive the deck mesh, tyres and chassis.
  road(x: number) {
    const at = this.rover.landing - berth;
    if (x >= rampEnd) return this.rover.surface(at + x);
    const u = Math.max(0, (x - rampStart) / (rampEnd - rampStart));
    return this.floor + (this.pad - this.floor) * u;
  }
  depart(board: boolean, cut: boolean) {
    this.cut = cut;
    const r = this.rover;
    this.kind = r.spec.lift ? 'flyout' : board ? 'board' : 'pickup';
    if (this.kind === 'board') this.approach = offsetTo(r.landing, r.x);
    if (this.pickup) {
      this.platform = r.y;
      for (let dx = -78; dx <= 78; dx += 13) this.platform = Math.max(this.platform, r.surface(r.x + dx));
      this.platform += 10;
    }
  }
  sample(t: number) {
    this.progress = t;
    const p = 1 - t;
    // Clear the ramp footprint while the hatch opens. Repositioning samples
    // the actual wheel heights without advancing travel or discovery credit.
    if (this.approach && this.rover.x !== this.rover.landing)
      this.rover.relocate(this.rover.landing + this.approach * (1 - ease(p / 0.03)));
    if (this.pickup) {
      this.height = 1 - ease(p / 0.32) + ease((p - 0.75) / 0.25);
      this.lower = ease((p - 0.25) / 0.15);
      this.attach = ease((p - 0.34) / 0.06);
      this.lift = pickupHeight * ease((p - 0.41) / 0.29);
      this.door = ease((p - 0.16) / 0.14) * (1 - ease((p - 0.69) / 0.09));
      this.roll = 1 - ease((p - 0.585) / 0.11);
      this.wash = ease(p / 0.26) * (1 - ease((p - 0.73) / 0.26));
      this.extension = this.heat = this.cloud = this.ramp = this.spring = 0;
      this.down = 1;
      return;
    }
    this.down = ease((t - 0.05) / 0.55);
    const descent = (t - 0.34) / (touchdown - 0.34);
    this.height = this.leaving
      ? 1 - ease(descent)
      : 1 - 0.76 * ease(descent / 0.65) - 0.24 * ease((descent - 0.54) / 0.46);
    this.extension = ease((t - gearStart) / gearDuration);
    this.door = ease((t - 0.666) / 0.056) * (1 - ease((t - 0.971) / 0.029));
    this.ramp = ease((t - rampOpen) / 0.04) * (1 - ease((t - 0.936) / 0.034));
    this.roll = ease((t - rollStart) / (rollEnd - rollStart));
    const contact = Math.max(0, ((t - touchdown) * (landingSeconds - contactSeconds)) / (1 - touchdown));
    // Damped displacement at contact, with a gentler unload on takeoff.
    const wave = contact > 1.9 ? 0 : Math.sin((contact * 6.6) / Math.sqrt(this.weight)) * Math.exp(-contact * 2.7);
    this.spring = 3 * this.roll - (this.leaving ? 0 : wave * 15 * this.weight);
    this.cloud = 1 - ease(Math.abs(t - 0.34) / (this.leaving ? 0.115 : 0.079));
    this.heat = ease(t / 0.125) * (1 - ease((t - 0.185) / 0.145));
    this.wash = ease((t - 0.43) / 0.125) * (1 - ease((t - touchdown) / 0.127));
  }
}
