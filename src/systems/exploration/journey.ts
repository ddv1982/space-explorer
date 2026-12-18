import type { Rover } from './rover';
import { flags } from '@/config/discoveries';
import { trails } from '@/config/trails';
import { circumference, offsetTo } from './survey';
import { hours, phase } from './fieldTrip';

const range = 152;
export class Journey {
  private start = 0;
  private measuring = true;
  private leftHome = false;
  get departed() {
    return this.leftHome;
  }
  private entered = 0;
  private held = 0;
  private stage = 0;
  wideView = false;
  onTrail = false;
  lapped = false;
  readonly plan;
  readonly heart: number;
  habitat: number;
  constructor(
    readonly rover: Rover,
    hour = 12
  ) {
    this.plan = trails[rover.world.event];
    this.heart = (this.plan.forks[0] + this.plan.forks[1]) / 2;
    this.habitat = this.refuge(hour);
  }
  private refuge(hour: number) {
    // The pilot is prompted to switch time while parked beside a nocturnal nest.
    if (this.plan.encounter === 'nocturnal') return this.plan.habitat;
    return this.plan.habitat + Math.sin(((hour - 6) * Math.PI) / 12) * 195;
  }
  floats(elapsed: number, front: { progress: number; x: number }) {
    return (
      this.rover.world.event === 'gravity' &&
      !this.onTrail &&
      (elapsed < 12 || (front.progress > 0 && front.progress < 1 && Math.abs(front.x - this.rover.x) < 520))
    );
  }
  get circuitProgress() {
    return this.lapped
      ? 1
      : this.measuring
        ? Math.min(0.99, Math.abs(this.rover.travel - this.start) / circumference)
        : 0;
  }
  get restarting() {
    return !this.measuring && !this.lapped;
  }
  get home() {
    return offsetTo(this.rover.x, this.rover.landing);
  }
  get canBoard() {
    return this.leftHome && Math.abs(this.home) < 120;
  }
  get atLaunch() {
    return !this.leftHome && !this.onTrail && Math.abs(this.home) < 105;
  }
  approachTrail() {
    const [a, b] = this.plan.forks;
    const west = Math.abs(offsetTo(this.rover.x, a)) <= Math.abs(offsetTo(this.rover.x, b));
    this.shortcut();
    this.rover.relocate(west ? a : b);
  }
  get fork() {
    const [a, b] = this.plan.forks;
    return Math.abs(this.rover.x - a) < 155 ? 0 : Math.abs(this.rover.x - b) < 155 ? 1 : -1;
  }
  open(hour: number, mask: number) {
    return !this.plan.opens || !!(mask & flags.wonder) || this.plan.opens === hours[phase(hour)].toLowerCase();
  }
  get inside() {
    const [a, b] = this.plan.forks;
    return this.onTrail ? Math.max(0, Math.min(1, (this.rover.x - a) / 480, (b - this.rover.x) / 480)) : 0;
  }
  get stepsDone() {
    return this.stage;
  }
  get completed() {
    return this.stage === this.plan.steps.length;
  }
  get current() {
    return this.plan.steps[this.stage];
  }
  stepX(i: number) {
    const [offset, action] = this.plan.steps[i];
    return this.heart + (action !== 'note' && this.entered === 1 ? -offset : offset);
  }
  get goal() {
    return this.completed ? this.heart : this.stepX(this.stage);
  }
  get inRange() {
    const reach = this.current?.[1] === 'boost' && this.rover.world.vehicle === 'Skimming' ? 285 : range;
    return Math.abs(this.rover.x - this.goal) < reach;
  }
  get canListen() {
    return this.onTrail && this.current?.[1] === 'listen' && this.inRange;
  }
  shortcut() {
    this.measuring = false;
    this.leave();
  }
  enter() {
    this.entered = this.fork;
    this.onTrail = true;
    this.stage = this.held = 0;
    this.rover.speed = 0;
    this.rover.direction = this.entered ? -1 : 1;
    this.rover.bridge = this.plan.path === 'bridge';
  }
  leave() {
    this.onTrail = false;
    this.rover.bridge = false;
  }
  private get duration() {
    const action = this.current[1];
    return action === 'note' ? 0.01 : action === 'drift' || action === 'boost' ? 0.22 : 0.45;
  }
  get progress() {
    return this.completed ? 1 : (this.stage + this.held / this.duration) / this.plan.steps.length;
  }
  private ready(hour: number) {
    const { speed, cruiseSpeed, altitude, coasting } = this.rover;
    switch (this.current[1]) {
      case 'stop':
        return Math.abs(speed) < 10;
      case 'boost':
        return Math.abs(speed) > cruiseSpeed * 1.2;
      case 'drift':
        return coasting && Math.abs(speed) > 15 && Math.abs(speed) < cruiseSpeed;
      case 'climb':
        return altitude > 28;
      case 'descend':
        return altitude < -5;
      case 'note':
        return true;
      case 'sweep':
      case 'listen':
        return false;
      default:
        return this.current[1] === hours[phase(hour)].toLowerCase();
    }
  }
  advance(ring: (i: number) => void) {
    const [offset, action] = this.current;
    ring(action === 'note' ? Math.sign(offset) + 1 : this.stage);
    this.stage++;
    this.held = 0;
    return this.completed ? 'wonder' : 'next';
  }
  step(dt: number, hour: number, ring: (i: number) => void) {
    const { x, travel } = this.rover;
    // The local clock guides the flock even with motion disabled. Changing
    // the hour shifts the habitat along a safe stretch of road.
    this.habitat = this.refuge(hour);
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
    const [a, b] = this.plan.forks;
    if (x < a - (this.entered === 0 ? 165 : 0) || x > b + (this.entered === 1 ? 165 : 0)) {
      this.leave();
      return 'exit';
    }
    if (this.completed) return;
    this.held = this.inRange && this.ready(hour) ? this.held + dt : 0;
    if (this.held >= this.duration) return this.advance(ring);
  }
}
