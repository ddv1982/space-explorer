import type { PlayerStateData } from '../PlayerState';
import { depth } from './forces';
import type { Rover } from './rover';
import { trails, type Trail } from '@/config/trails';
import { circumference, offsetTo, stepPosition, habitat } from './survey';
import { hours, phase } from './fieldTrip';

const range = 152;
const ventReach = 330;
export class Journey {
  private leftHome = false;
  get departed() {
    return this.leftHome;
  }
  private approach = 0;
  private held = 0;
  private settling = false;
  private charging = false;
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
    this.charging = this.settling = false;
    this.echoStep = this.riding ? -1 : 0;
    this.held = 0;
  }
  wideView = false;
  lapped = false;
  readonly plan;
  readonly cycleMs: number = 0;
  readonly heart: number;
  habitat: number;
  constructor(
    readonly rover: Rover,
    hour = 12,
    readonly ferry?: PlayerStateData['ferry']
  ) {
    this.plan = trails[rover.world.event];
    if (this.plan.signal) for (const ms of this.plan.signal.beat) this.cycleMs += ms;
    this.heart = rover.wonder.centre;
    this.habitat = habitat(this.plan, hour);
  }
  // Time since the second accepted step drives the mirror, lighthouse
  // and calf. Re-entering on a return lap requires another close pass.
  reply = 0;
  // The lamp runs on driving time, independent of the survey and Listen.
  lampMs = 0;
  get atLamp() {
    return !!this.cycleMs && Math.abs(this.rover.x - this.heart) < range && Math.abs(this.rover.speed) < 10;
  }
  get fall() {
    return this.stage >= 2 ? Math.min(1, Math.max(0, (12 - this.rover.altitude) / 17)) : 0;
  }
  get circuitProgress() {
    return this.lapped ? 1 : Math.min(0.99, Math.abs(this.rover.travel) / circumference);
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
    return depth(this.rover.world, this.rover.x) >= 0;
  }
  get inside() {
    return Math.max(
      0,
      Math.min(1, depth(this.rover.world, this.rover.x) / (this.plan.path === 'inversion' ? 240 : 480))
    );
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
    return stepPosition(this.plan, this.heart, i, this.rover.x, this.approach);
  }
  get goal() {
    return this.completed ? this.heart : this.stepX(this.stage);
  }
  // The vent can carry a sweep past the glass during its 420 ms hold.
  charge(active: boolean) {
    this.charging =
      active && !this.riding && this.rover.world.event === 'embers' && this.current?.[1] === 'sweep' && this.inRange;
  }
  get inRange() {
    // Adjacent notes are 300 units apart. Leave a gap so the last note
    // needs a return towards the middle even on high refresh displays.
    const action = this.current?.[1];
    const reach = action === 'note' ? 105 : action === 'boost' && this.rover.world.vehicle === 'Skimming' ? 285 : range;
    return Math.abs(this.rover.x - this.goal) < (this.settling || this.charging ? ventReach : reach);
  }
  get canListen() {
    return this.inWonder && this.current?.[1] === 'listen' && this.inRange;
  }
  private get duration() {
    const action = this.current[1];
    return action === 'note' || action === 'cross' ? 0.01 : action === 'drift' || action === 'boost' ? 0.22 : 0.45;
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
      case 'cross':
        return Math.abs(speed) > 1;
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
        if (this.rover.world.event === 'embers' && coasting) return true;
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
    this.charging = this.settling = false;
    const [offset, action] = this.current;
    if (action === 'note') this.rover.wonder.response = 1;
    if (action === 'sweep' && this.rover.world.event === 'beacon') this.rover.wonder.chime = 1;
    ring(action === 'note' ? Math.sign(offset) + 1 : this.stage);
    this.stage++;
    // Zero is dormant. Start on acceptance so a sweep at the last
    // reachable pixel cannot miss the response on the following tick.
    if (this.stage === 2) this.reply = 0.001;
    this.held = 0;
    return this.completed ? 'wonder' : 'next';
  }
  step(dt: number, hour: number, ring: (i: number) => void) {
    const { x, travel } = this.rover;
    if (this.stage >= 2) {
      this.reply =
        this.inWonder &&
        (this.reply || (Math.abs(x - this.stepX(1)) < range && this.ready(hour, this.plan.steps[1][1])))
          ? this.reply + dt
          : 0;
    }
    this.lampMs = this.atLamp ? this.lampMs + dt * 1000 : 0;
    // Keep the exposed rail visible while the pilot listens at the shelter.
    if (this.lampMs && this.stage && this.rover.world.event === 'beacon') this.rover.wonder.chime = 1;
    // The local clock guides the flock even with motion disabled. Changing
    // the hour shifts the habitat along a safe stretch of road.
    this.habitat = habitat(this.plan, hour);
    if (Math.abs(this.home) > 500) this.leftHome = true;
    if (!this.lapped && Math.abs(travel) >= circumference - 120 && this.canBoard) {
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
      this.charging = this.settling = false;
      this.held = 0;
      if (!this.stage) this.approach = 0;
      return;
    }
    if (this.completed) return;
    // Test the footprint at both ends of the input frame. Only a brake or
    // the final glide begun over the glass can carry beyond the normal reach.
    if (this.rover.world.event === 'embers') {
      const { braking, coasting, previousX } = this.rover;
      const action = this.current[1];
      const distance = Math.abs(x - this.goal);
      if (distance >= ventReach) this.charging = false;
      const overGlass = distance < range || Math.abs(previousX - this.goal) < range;
      const started = overGlass && (action === 'sweep' || (action === 'stop' && braking));
      this.settling = distance < ventReach && (braking || coasting) && (this.settling || started);
    }
    this.held = this.inRange && this.ready(hour, this.current[1]) ? this.held + dt : 0;
    if (this.held >= this.duration) return this.advance(ring);
  }
}
