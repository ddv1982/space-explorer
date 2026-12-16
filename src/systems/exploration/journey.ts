import type { Rover } from './rover';
import { circumference, offsetTo } from './survey';
import { phase } from './fieldTrip';

export const forks = [2000, 5300];
export const refuge = -900;
export const heart = (forks[0] + forks[1]) / 2;
export const spires = [heart - 270, heart, heart + 270];

// A circuit counts signed travel from the landing, in either direction.
// Shortcuts may return to the pad but cannot substitute for driving the loop.
export class Journey {
  private start = 0;
  private measuring = true;
  private leftHome = false;
  private entered = 0;
  private chime = -1;
  private direction = 0;
  private held = 0;
  wideView = false;
  onTrail = false;
  completed = false;
  lapped = false;
  constructor(readonly rover: Rover) {}
  get home() {
    return offsetTo(this.rover.x, this.rover.landing);
  }
  get canBoard() {
    return this.leftHome && Math.abs(this.home) < 120;
  }
  get fork() {
    return forks.findIndex((x) => Math.abs(this.rover.x - x) < 155);
  }
  get guest() {
    return Math.abs(this.rover.x - refuge) < 185;
  }
  get inside() {
    return this.onTrail
      ? Math.max(0, Math.min(1, (this.rover.x - forks[0]) / 480, (forks[1] - this.rover.x) / 480))
      : 0;
  }
  shortcut() {
    this.measuring = false;
    this.leave();
  }
  enter() {
    this.entered = this.fork;
    this.onTrail = true;
    this.held = 0;
    this.chime = -1;
    this.completed = false;
    this.rover.speed = 0;
    this.rover.direction = this.entered ? -1 : 1;
  }
  leave() {
    this.onTrail = false;
  }
  step(dt: number, hour: number, ring: (i: number) => void) {
    const { x, travel, world, speed, altitude, cruiseSpeed } = this.rover;
    if (Math.abs(this.home) > 500) this.leftHome = true;
    if (!this.measuring && Math.abs(this.home) < 35) {
      this.start = travel + this.home;
      this.measuring = true;
    }
    if (this.measuring && !this.lapped && Math.abs(travel - this.start) >= circumference - 120 && this.canBoard) {
      this.lapped = true;
      return 'circuit';
    }
    if (!this.onTrail) return;
    if (x < forks[0] - (this.entered === 0 ? 165 : 0) || x > forks[1] + (this.entered === 1 ? 165 : 0)) {
      this.leave();
      return 'exit';
    }
    if (this.completed) return;
    const still = Math.abs(speed) < 12;
    const coast = !still && Math.abs(speed) < cruiseSpeed * 1.1;
    const boosted = Math.abs(speed) > cruiseSpeed * 1.2;
    const clock = phase(hour);
    let ready = false;
    if (world.event === 'choir') {
      const index = spires.findIndex((at) => Math.abs(x - at) < 76);
      if (index < 0 || index === this.chime) return;
      ring(index);
      if (this.chime === 1 && index === 1 + this.direction && this.direction !== 0) ready = true;
      this.direction = index === 1 && this.chime >= 0 ? index - this.chime : 0;
      this.chime = index;
    } else {
      const near = Math.abs(x - heart) < 390;
      if (near)
        switch (world.event) {
          case 'shoal':
          case 'clock':
          case 'beacon':
            ready = still;
            break;
          case 'leviathan':
          case 'nursery':
            ready = coast;
            break;
          case 'gravity':
          case 'embers':
            ready = boosted;
            break;
          case 'windows':
            ready = clock === 2;
            break;
          case 'sails':
            ready = clock === 1;
            break;
          case 'garden':
            ready = altitude < -5;
            break;
          case 'suns':
            ready = clock === 2 && still;
            break;
          case 'migration':
            ready = altitude > 25;
            break;
          case 'dawn':
            ready = clock === 0;
            break;
        }
      this.held = ready ? this.held + dt : 0;
      ready = this.held >= 0.65;
    }
    if (ready) {
      this.completed = true;
      return 'wonder';
    }
  }
}
