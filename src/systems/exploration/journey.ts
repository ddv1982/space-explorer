import { depth } from './forces';
import type { Rover } from './rover';
import { trails, type Trail } from '@/config/trails';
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
  private approach = 0;
  private held = 0;
  private stage = 0;
  // An echo can be played anywhere. While active it owns the move timer.
  private echoStep = -1;
  private outbound = 0;
  get riding() {
    return this.echoStep >= 0;
  }
  get echoHint() {
    return this.echoStep + 1 + '/2 · ' + this.plan.echo[this.echoStep][1];
  }
  toggleEcho() {
    this.echoStep = this.riding ? -1 : 0;
    this.held = 0;
  }
  wideView = false;
  lapped = false;
  readonly plan;
  readonly heart: number;
  habitat: number;
  constructor(
    readonly rover: Rover,
    hour = 12
  ) {
    this.plan = trails[rover.world.event];
    this.heart = rover.wonder.centre;
    this.habitat = this.refuge(hour);
  }
  private refuge(hour: number) {
    // The pilot is prompted to switch time while parked beside a nocturnal nest.
    if (this.plan.encounter === 'nocturnal') return this.plan.habitat;
    return this.plan.habitat + Math.sin(((hour - 6) * Math.PI) / 12) * 195;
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
    return !this.leftHome && Math.abs(this.home) < 105;
  }
  get inWonder() {
    return !this.rover.pass && depth(this.rover.world, this.rover.x) >= 0;
  }
  get inside() {
    return this.rover.pass
      ? 0
      : Math.max(0, Math.min(1, depth(this.rover.world, this.rover.x) / (this.plan.path === 'inversion' ? 240 : 480)));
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
    // Mirror the sequence for a westbound approach, then keep the target
    // fixed through reversals and missed steps. The crystals have fixed pitches.
    const direction = this.approach || Math.sign(offsetTo(this.rover.x, this.heart)) || 1;
    return this.heart + (action === 'note' ? offset : direction * offset);
  }
  get goal() {
    return this.completed ? this.heart : this.stepX(this.stage);
  }
  get inRange() {
    const reach = this.current?.[1] === 'boost' && this.rover.world.vehicle === 'Skimming' ? 285 : range;
    return Math.abs(this.rover.x - this.goal) < reach;
  }
  get canListen() {
    return this.inWonder && this.current?.[1] === 'listen' && this.inRange;
  }
  shortcut() {
    this.measuring = false;
    this.echoStep = -1;
    this.held = 0;
  }
  private get duration() {
    const action = this.current[1];
    return action === 'note' ? 0.01 : action === 'drift' || action === 'boost' ? 0.22 : 0.45;
  }
  get progress() {
    return this.completed ? 1 : (this.stage + (this.riding ? 0 : this.held / this.duration)) / this.plan.steps.length;
  }
  // Discoveries on the return leg have no step order or time limit.
  reveals(hour: number) {
    return this.ready(hour, this.plan.reveal[0]);
  }
  private ready(hour: number, action: Trail['steps'][number][1] | Trail['echo'][number][0]) {
    const { speed, cruiseSpeed, altitude, coasting } = this.rover;
    switch (action) {
      case 'cruise':
        return !this.rover.boosting && Math.abs(speed) > 0.75 * cruiseSpeed;
      case 'reverse':
        return speed * this.outbound < -35;
      case 'stop':
        return Math.abs(speed) < 10;
      case 'boost':
        return Math.abs(speed) > cruiseSpeed * 1.2;
      case 'drift':
        // The calf can match a fast glide. Echoes and remote secrets
        // still ask the pilot to settle to cruising speed first.
        return coasting && Math.abs(speed) > 15 && ((!this.riding && this.inWonder) || Math.abs(speed) < cruiseSpeed);
      case 'climb':
        return altitude > 28;
      case 'descend':
        return altitude < -5;
      case 'note':
        return true;
      case 'sweep':
        if (this.rover.world.event === 'beacon') return coasting && Math.abs(speed) > 15;
        if (this.rover.world.event === 'dawn') return altitude < -5;
        return Math.abs(speed) < 10;
      case 'listen':
        return false;
      default:
        return action === hours[phase(hour)].toLowerCase();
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
    if (this.inWonder && !this.approach) this.approach = x > this.heart ? -1 : 1;
    if (this.riding) {
      const action = this.plan.echo[this.echoStep][0];
      this.held = this.ready(hour, action) ? this.held + dt : 0;
      if (this.held < (action === 'drift' ? 0.16 : 0.4)) return;
      this.held = 0;
      if (this.echoStep === 0) {
        this.outbound = this.rover.direction;
        this.echoStep++;
        ring(1);
        return 'answer';
      }
      this.echoStep = -1;
      return 'echo';
    }
    if (!this.inWonder) {
      this.held = 0;
      if (!this.stage) this.approach = 0;
      return;
    }
    if (this.completed) return;
    this.held = this.inRange && this.ready(hour, this.current[1]) ? this.held + dt : 0;
    if (this.held >= this.duration) return this.advance(ring);
  }
}
