import { visitors } from '@/config/atlas';
import { ease } from '../flight/passage';

// Something on every world is alive that did not look it. It shows itself in three steps
// that build on each other, over one long visit or several short ones. Nothing asks for
// them, nothing explains them, and a missed one comes back.
export type Appearance = 'ripple' | 'gaze' | 'descent' | 'greeting';
/** Seconds that each appearance lasts, and the second of the descent from which it has been met. */
export type Tempo = Record<Appearance | 'met', number> & {
  /** Quiet seconds before the first sign, and the least between two appearances. */
  waits?: [first: number, between: number];
};
const waits = [24, 38];
export const known = { ripple: 1, gaze: 2, descent: 4 } as const;
/** How long an interrupted appearance takes to dissolve. */
const farewell = 1.6;

export class Visitor {
  kind?: Appearance;
  age = 0;
  /** 1 while it is here, falling to 0 when the pilot turns to something else. */
  presence = 0;
  /** Where its attention hangs beside the pilot: it stops when you stop and catches up when you drive. */
  trail = 0;
  private wait: number;
  private rest = 0;
  private hour = -1;
  /** Seconds the clock has stood still, as it does for pilots who keep the sky still. */
  private frozen = 0;
  /** The pilot turned to something else, and it is dissolving. */
  leaving = false;
  /** Something else is still crossing the picture. It waits for that to finish. */
  held = false;
  /** Only pilots who met it before can be greeted, once per visit. */
  private greets: boolean;
  private seen: number;

  constructor(
    private readonly level: number,
    readonly tempo: Tempo,
    private readonly roll: () => number = Math.random
  ) {
    this.seen = visitors.read()[level - 1];
    this.greets = this.met && roll() < 0.6;
    this.wait = this.met ? 40 + 50 * roll() : (tempo.waits ?? waits)[0];
  }

  get met() {
    return !!(this.seen & known.descent);
  }
  get active() {
    return !!this.kind;
  }
  /** The one moment that deserves silence. */
  get hush() {
    return this.kind === 'descent' ? ease(this.age / 4) * ease((this.tempo.descent - this.age) / 6) * this.presence : 0;
  }

  private next(hour: number): Appearance | undefined {
    if (this.met) return this.greets ? (this.lowSun(hour) && this.roll() < 0.3 ? 'descent' : 'greeting') : undefined;
    if (!(this.seen & known.ripple)) return 'ripple';
    // It takes an interest in a pilot who stops to look. In the end it comes anyway.
    if (!(this.seen & known.gaze)) return this.rest > 2 || this.wait < -45 ? 'gaze' : undefined;
    return this.lowSun(hour) ? 'descent' : undefined;
  }
  /** From late afternoon until after sunrise, when its light can fill the bay. A stopped clock gets there by patience. */
  private lowSun(hour: number) {
    return hour > 17 || hour < 6.5 || this.frozen > 90;
  }
  private learn(bit: number) {
    if (this.seen & bit) return;
    this.seen |= bit;
    visitors.add(this.level, bit);
  }

  /** `open` is a quiet stretch under open sky: nobody talking, no other event, not in the grotto. */
  step(dt: number, hour: number, speed: number, open: boolean, sheltered = false) {
    if (dt <= 0) return;
    this.trail += (-speed * 0.9 - this.trail) * (1 - Math.exp(-dt * 0.9));
    this.rest = Math.abs(speed) < 2 ? this.rest + dt : 0;
    this.frozen = hour === this.hour ? this.frozen + dt : 0;
    this.hour = hour;
    if (!this.kind) {
      this.wait -= dt;
      if (this.wait > 0 || !open || this.held || sheltered || !this.next(hour)) return;
      // They may have met in another tab since this visit began.
      this.seen |= visitors.read()[this.level - 1];
      this.kind = this.next(hour);
      if (!this.kind) return;
      this.age = this.presence = 0;
      this.leaving = false;
      return;
    }
    this.age += dt;
    if (sheltered) this.leaving = true;
    this.presence = Math.max(0, Math.min(1, this.presence + (this.leaving ? -dt / farewell : dt)));
    const over = this.age >= this.tempo[this.kind];
    // Only what the pilot saw to the end counts.
    if (!this.leaving) {
      if (this.kind === 'descent' && this.age >= this.tempo.met) this.learn(known.descent);
      else if (over && this.kind === 'ripple') this.learn(known.ripple);
      else if (over && this.kind === 'gaze') this.learn(known.gaze);
    }
    if (!over && !(this.leaving && !this.presence)) return;
    if (this.met) this.greets = false;
    this.wait = (this.tempo.waits ?? waits)[1] + 14 * this.roll();
    this.kind = undefined;
    this.presence = 0;
  }

  /** Dissolve while something bigger than the drive has the picture. */
  part(dt: number) {
    if (!this.kind) return;
    this.leaving = true;
    this.step(dt, this.hour, 0, false);
  }

  /** Stage one moment for a picture or a test. */
  pose(kind: Appearance, age: number) {
    this.kind = kind;
    this.age = age;
    this.presence = 1;
  }
}
