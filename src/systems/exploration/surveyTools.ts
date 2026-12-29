import { Sights, sightRange } from './sights';
import { planetJournal } from '@/config/atlas';
import { circumference, longitude, offsetTo, westEdge } from './survey';
import { site, type Site, journalGoals } from '@/config/discoveries';
import { surfaces } from '@/config/surfaces';
import { phase } from './fieldTrip';
import type { Journey } from './journey';

export const sectors = 30;
export const cell = (x: number) => Math.floor(((longitude(x) - westEdge) * sectors) / circumference);
const maps = planetJournal('routes', (1 << sectors) - 1);
const bearings = new Map<number, Site>();
export function pin(level: number, id?: Site) {
  if (id === undefined) bearings.delete(level);
  else bearings.set(level, id);
}
export function pinned(level: number) {
  return bearings.get(level);
}
export function explored(level: number) {
  return maps.read()[level - 1];
}

export class SurveyTools {
  private dirty = false;
  private calm = 0;
  private matchingSeconds = 0;
  private answer = false;
  private lead?: { index: number; remaining: number };
  get trail() {
    if (!this.lead || this.tracking || this.companion || this.journey.riding) return;
    return this.sights.places[this.lead.index];
  }
  // Prefer a sight that can be experienced in this light. Never change a Journal pin.
  follow(hour: number) {
    if (this.tracking || this.companion) return;
    this.lead = undefined;
    let best = Infinity;
    this.sights.places.forEach(([x, when], index) => {
      if (this.sights.recorded & (1 << index)) return;
      const distance = Math.abs(offsetTo(this.journey.rover.x, x));
      const cost = distance + (when === phase(hour) ? 0 : circumference);
      if (distance > sightRange && cost < best) {
        best = cost;
        this.lead = { index, remaining: 16 };
      }
    });
  }
  sweep = 0;
  private flight?: { goal: number; pin?: Site; sight?: Sights['tracked']; remaining: number; direction: number };
  get companion() {
    const flight = this.flight;
    return flight && flight.pin === this.pin && flight.sight === this.sights.tracked ? flight.direction : 0;
  }
  mapped: number;
  readonly level: number;
  readonly sights: Sights;
  constructor(
    readonly journey: Journey,
    public completed: number
  ) {
    this.level = surfaces.indexOf(journey.rover.world) + 1;
    this.mapped = explored(this.level);
    this.sights = new Sights(this.level);
  }
  get range() {
    return (this.completed >= journalGoals.scanner ? 1250 : 720) + this.journey.rover.kit.Resonance * 45;
  }
  get pin() {
    return pinned(this.level);
  }
  get tracking() {
    return this.pin !== undefined || this.sights.tracked !== undefined;
  }
  get close() {
    return Math.abs(offsetTo(this.journey.rover.x, this.journey.habitat)) < 185;
  }
  get friendly() {
    switch (this.journey.plan.encounter) {
      case 'curious':
      case 'protective':
        return this.calm >= 1.2;
      case 'timid':
        return this.calm >= 2;
      case 'musical':
      case 'ancient':
        return this.answer;
      case 'playful':
      case 'migratory':
        return this.matchingSeconds >= 0.28;
      case 'nocturnal':
        return this.night && this.calm >= 0.65;
    }
  }
  private night = false;
  get awake() {
    return this.journey.plan.encounter !== 'nocturnal' || this.night;
  }
  // Freeze the chosen bearing for this flight. A nearby mineral or an
  // unrelated habitat can temporarily take over the interaction button.
  guideTo(distance = 0) {
    this.flight = distance
      ? {
          goal: this.journey.rover.travel + distance,
          pin: this.pin,
          sight: this.sights.tracked,
          remaining: 12,
          direction: Math.sign(distance),
        }
      : undefined;
  }
  pulse() {
    this.sweep = 1;
    if (this.close) this.answer = true;
  }
  update(dt: number, hour: number) {
    const { rover, plan } = this.journey;
    const trail = this.trail;
    if (this.lead) {
      const distance = trail ? offsetTo(rover.x, trail[0]) : 0;
      if (rover.speed * Math.sign(distance) > 10) this.lead.remaining = 16;
      if (Math.abs(distance) <= sightRange || (this.lead.remaining -= dt) <= 0) this.lead = undefined;
    }
    const unit = 1 << cell(rover.x);
    if (!(this.mapped & unit)) {
      this.mapped |= unit;
      this.dirty = true;
    }
    const flight = this.flight;
    if (flight && rover.speed * flight.direction > 10) flight.remaining = 12;
    if (
      flight &&
      ((flight.remaining -= dt) <= 0 || !this.companion || (flight.goal - rover.travel) * flight.direction <= 96)
    )
      this.flight = undefined;
    this.sweep = Math.max(0, this.sweep - dt / 3);
    this.night = phase(hour) === 3;
    const speed = Math.abs(rover.speed);
    const nearby = this.close;
    this.calm = nearby && speed < 10 ? this.calm + dt : 0;
    if (!nearby) {
      this.matchingSeconds = 0;
      this.answer = false;
    } else if (
      plan.encounter === 'playful'
        ? rover.boosting && speed > rover.cruiseSpeed * 1.12
        : rover.coasting && speed > 20 && speed <= rover.cruiseSpeed * 1.1
    )
      this.matchingSeconds += dt;
    else this.matchingSeconds = 0;
  }
  save() {
    if (!this.dirty) return;
    maps.add(this.level, this.mapped);
    this.dirty = false;
  }
  recover(id: number) {
    if (!this.tracking || this.pin === id) this.flight = undefined;
    if (this.pin === id) pin(this.level);
    if (id === site.circuit) {
      this.dirty = true;
      this.mapped = (1 << sectors) - 1;
    }
  }
}
