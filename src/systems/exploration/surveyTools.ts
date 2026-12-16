import { createStoredPreference } from '@/storage/storedPreference';
import { circumference, longitude, offsetTo, westEdge } from './survey';
import { site, type Site } from '@/config/discoveries';
import { surfaces } from '@/config/surfaces';
import { phase } from './fieldTrip';
import type { Journey } from './journey';

export const immersive = createStoredPreference('space-explorer.immersive.v1', (v) => v === true);
export const sectors = 30;
export const cell = (x: number) => Math.floor(((longitude(x) - westEdge) * sectors) / circumference);
const maps = createStoredPreference('space-explorer.routes.v1', (v) =>
  surfaces.map((_, i) => {
    const n = Array.isArray(v) ? v[i] : 0;
    return Number.isInteger(n) && n >= 0 && n < 1 << sectors ? Number(n) : 0;
  })
);
const bearings = new Map<number, Site>();
export function pin(level: number, id?: Site) {
  if (id === undefined) bearings.delete(level);
  else bearings.set(level, id);
}
export function pinned(level: number) {
  return bearings.get(level);
}
export function explored(level: number) {
  return maps.get()[level - 1] | maps.reload()[level - 1];
}

export class SurveyTools {
  private dirty = false;
  private calm = 0;
  private speed = 0;
  private answer = false;
  sweep = 0;
  mapped: number;
  readonly level: number;
  constructor(
    readonly journey: Journey,
    public completed: number
  ) {
    this.level = surfaces.indexOf(journey.rover.world) + 1;
    this.mapped = explored(this.level);
  }
  get range() {
    return (this.completed >= 3 ? 1250 : 720) + this.journey.rover.kit.Resonance * 45;
  }
  get pin() {
    return pinned(this.level);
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
        return this.speed >= 0.28;
      case 'nocturnal':
        return this.night;
    }
  }
  private night = false;
  get awake() {
    return this.journey.plan.encounter !== 'nocturnal' || this.night;
  }
  pulse() {
    this.sweep = 1;
    if (this.close && !this.journey.onTrail) this.answer = true;
  }
  update(dt: number, hour: number) {
    const { rover, plan } = this.journey;
    const unit = 1 << cell(rover.x);
    if (!(this.mapped & unit)) {
      this.mapped |= unit;
      this.dirty = true;
    }
    this.sweep = Math.max(0, this.sweep - dt / 3);
    this.night = phase(hour) === 3;
    const speed = Math.abs(rover.speed);
    const nearby = this.close && !this.journey.onTrail;
    this.calm = nearby && speed < 10 ? this.calm + dt : 0;
    if (!nearby) {
      this.speed = 0;
      this.answer = false;
    } else if (
      plan.encounter === 'playful' ? speed > rover.cruiseSpeed * 1.12 : speed > 20 && speed <= rover.cruiseSpeed * 1.1
    )
      this.speed += dt;
  }
  save() {
    if (!this.dirty) return;
    const local = maps.get(),
      stored = maps.reload();
    stored[this.level - 1] |= this.mapped;
    maps.set(stored.map((bits, i) => bits | local[i]));
    this.dirty = false;
  }
  recover(id: number) {
    if (this.pin === id) pin(this.level);
    if (id === site.circuit) {
      this.dirty = true;
      this.mapped = (1 << sectors) - 1;
    }
  }
}
