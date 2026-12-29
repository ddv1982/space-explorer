import { bonds, visitors } from '@/config/atlas';
import { temperaments } from '@/config/fieldGuide';
import { phase } from './fieldTrip';
import type { Rover } from './rover';
import { ease } from '../flight/passage';

// Something on every world is alive that did not look it. It shows itself in three steps
// that build on each other, over one long visit or several short ones. A missed one comes back.
export type Appearance = 'ripple' | 'gaze' | 'descent' | 'greeting';
/** Seconds that each appearance lasts, and the second of the descent from which it has been met. */
export type Tempo = Record<Appearance | 'met', number>;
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
  private wait = 10;
  /** The pilot turned to something else, and it is dissolving. */
  leaving = false;
  /** Something else is still crossing the picture. It waits for that to finish. */
  held = false;
  private greeting = false;
  private seen: number;
  familiar = false;
  answered = false;
  private called = false;
  private calm = 0;
  private response = 0;
  distance = 0;
  beam = 0;
  private posed = false;
  wary = false;

  /** Negative for a recoil, positive for an approach. Never move a held composition. */
  gesture(still: boolean) {
    return still ? 0 : this.response;
  }
  get warmth() {
    return Math.max(0, this.response);
  }
  get listening() {
    return this.kind === 'descent' && !this.posed && !this.leaving && this.age >= 5 && this.age < this.tempo.met + 4;
  }
  call() {
    if (this.listening) this.called = true;
  }
  /** Only a live drive can answer. A sweep opens the exchange; trust takes an unbroken quiet approach. */
  respond(dt: number, rover: Rover, hour: number, storm: number) {
    if (dt <= 0 || this.posed || this.kind !== 'descent' || this.leaving) return;
    const [, pace, favourite] = temperaments[rover.world.event];
    const speed = Math.abs(rover.speed) / rover.cruiseSpeed;
    const near = ease((this.age - 4) / 6) * ease((this.tempo.met + 8 - this.age) / 5);
    this.wary = rover.boosting || speed > pace;
    const welcome = phase(hour) === favourite;
    this.calm = this.called && !this.wary ? this.calm + dt : 0;
    const wait = (this.familiar ? 1 : 2) + storm - (welcome ? 0.4 : 0);
    const approach = Math.max(this.familiar ? 0.62 : 0, this.called ? 0.35 + 0.65 * ease(this.calm / wait) : 0);
    const target = this.wary ? -1 : Math.max(approach, (welcome ? 0.24 : 0.12) - 0.45 * storm);
    const close = 1 - 0.6 * ease((this.distance - 0.16) / 0.48);
    this.response += (near * close * target - this.response) * (1 - Math.exp(-dt * (this.wary ? 2.8 : 1.5)));
    this.beam += (rover.direction - this.beam) * (1 - Math.exp(-dt * 1.8));
    if (this.answered || this.age < this.tempo.met || this.age > this.tempo.met + 7 || this.calm < wait) return;
    this.answered = true;
    if (!this.familiar) bonds.add(this.level, 1);
    return true;
  }

  get inviting() {
    return this.listening && !this.called && this.age >= 8 && this.age < 13;
  }
  get waiting() {
    return this.listening && this.called && !this.answered;
  }

  constructor(
    private readonly level: number,
    readonly tempo: Tempo,
    private readonly roll: () => number = Math.random
  ) {
    this.seen = visitors.read()[level - 1];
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

  private next(): Appearance {
    if (this.met) return this.greeting ? 'greeting' : 'descent';
    if (!(this.seen & known.ripple)) return 'ripple';
    return this.seen & known.gaze ? 'descent' : 'gaze';
  }
  private learn(bit: number) {
    if (this.seen & bit) return;
    this.seen |= bit;
    visitors.add(this.level, bit);
  }

  /** `open` means the picture is free; the arrival transmission may still be playing. */
  step(dt: number, hour: number, speed: number, open: boolean, sheltered = false) {
    if (dt <= 0) return;
    this.trail += (-speed * 0.9 - this.trail) * (1 - Math.exp(-dt * 0.9));
    if (!this.kind) {
      this.wait -= dt;
      if (this.wait > 0 || !open || this.held || sheltered) return;
      // They may have met in another tab since this visit began.
      this.seen |= visitors.read()[this.level - 1];
      this.kind = this.next();
      this.familiar = !!bonds.read()[this.level - 1];
      this.answered = this.called = this.posed = this.wary = false;
      this.calm = this.response = this.beam = 0;
      this.age = this.presence = 0;
      this.leaving = false;
      return;
    }
    if (sheltered) this.leaving = true;
    // At night it lingers beside the pilot. Song, gesture and discovery share this clock.
    const linger =
      this.kind === 'descent' && !this.leaving
        ? ease((Math.abs(hour - 12) - 5) / 2) * ease(1 - Math.abs(this.age - this.tempo.met) / 9)
        : 0;
    this.age += dt * (1 - 0.36 * linger);
    this.presence = Math.max(0, Math.min(1, this.presence + (this.leaving ? -dt / farewell : dt)));
    const over = this.age >= this.tempo[this.kind];
    // Only what the pilot saw to the end counts.
    if (!this.leaving && !this.posed) {
      if (this.kind === 'descent' && this.age >= this.tempo.met) this.learn(known.descent);
      else if (over && this.kind === 'ripple') this.learn(known.ripple);
      else if (over && this.kind === 'gaze') this.learn(known.gaze);
    }
    if (!over && !(this.leaving && !this.presence)) return;
    const complete = !this.leaving && (this.kind === 'descent' || this.kind === 'greeting');
    this.greeting = complete && this.kind === 'descent';
    this.wait = complete ? 42 + 16 * this.roll() : 1.5;
    this.kind = undefined;
    this.response = 0;
    this.presence = 0;
  }

  /** Dissolve while something bigger than the drive has the picture. */
  part(dt: number) {
    if (!this.kind) return;
    this.leaving = true;
    this.step(dt, 0, 0, false);
  }

  /** Stage one moment for a picture or a test. */
  pose(kind: Appearance, age: number) {
    this.posed = true;
    this.response = 0;
    this.kind = kind;
    this.age = age;
    this.presence = 1;
  }
}
