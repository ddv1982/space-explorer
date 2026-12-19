import { scenes, local, chatter, roaming, type SkyEvent } from '@/config/frontierEvents';
import { memoryBit, type Echo } from '@/config/atlas';
import { flags, network } from '@/config/discoveries';
import type { Line } from '@/config/story/chapters';
import type { Surface } from '@/config/surfaces';
import { createSeededRandom } from '@/utils/seededRandom';
import type { PlayerStateData } from '../playerState/types';
import { phase } from './fieldTrip';
import { unprompted } from './unprompted';

function consequences(level: number, state?: PlayerStateData) {
  const queue: Echo[] = [];
  if (!state) return queue;
  const bit = 1 << (level - 1);
  if (level === 6) {
    if (state.ferry === 'safe') queue.push('farShelter');
    if (state.ferry === 'missing') queue.push('farSilence');
  }
  if (level === 13 && state.freed) queue.push('farPod');
  if (level === 14 && state.fieldwork?.claims.some((m) => m & network)) queue.push('farEnd');
  if (level === 14 && state.korven === 'ally') queue.push('farAce');
  else if (state.truce && (level === 4 || level === 8 || level === 11)) queue.push('farWing');
  if ((state.rescues ?? 0) & bit) queue.push(level === 5 ? 'farFreight' : 'farWake');
  else if ((state.convoys ?? 0) & bit) queue.push('farBerth');
  if ((state.wrecks ?? 0) & bit) queue.push('farDebris');
  return queue;
}

// One clock per visit. A blocked radio can delay an entrance but never
// stretches an animation. No wall-clock time, timers or frame-dependent rolls.
export class Frontier {
  readonly moments;
  private readonly roll;
  private readonly queue;
  private wait = 4;
  private count = 0;
  private restored = false;
  private chatter = 0;
  private regional = true;
  private readonly returning;
  private debris = false;
  private previous?: SkyEvent;
  kind?: SkyEvent;
  response?: Echo;
  progress = 0;
  strength = 0;
  constructor(
    private world: Surface,
    level: number,
    region: number,
    private history: number,
    state?: PlayerStateData,
    messages?: { readonly quiet: boolean },
    snapshot?: { readonly letters: readonly number[] }
  ) {
    const seed = [world.event, region, history, state?.runSeed ?? 0].join('-');
    this.roll = createSeededRandom(seed);
    this.moments = unprompted(seed, messages, snapshot);
    this.queue = consequences(level, state);
    // Replay the visible consequence, but leave previously heard lines
    // in the Journal and bring fresh encounters forward.
    this.queue.sort((a, b) => Number(!!(history & memoryBit(a))) - Number(!!(history & memoryBit(b))));
    this.returning = history !== 0 && this.roll() < 0.4;
    this.regional = !history || this.roll() > 0.5;
    this.debris = !!((state?.flagships ?? 0) & (1 << (level - 1))) && !this.queue.includes('farDebris');
  }
  step(dt: number, hour: number, region: number, mask: number, quiet: boolean, travelling: boolean): Line | undefined {
    this.chatter -= dt;
    if (!this.restored && mask & (network | flags.secret)) {
      this.restored = true;
      this.queue.push('farTower');
    }
    if (this.kind) {
      this.progress = Math.min(1, this.progress + dt / 13);
      this.strength = Math.sin(Math.PI * this.progress) ** 2;
      if (this.progress >= 1) {
        this.kind = undefined;
        this.strength = 0;
      }
      return;
    }
    if (!quiet || (!travelling && this.count > 0 && !this.queue.length) || (this.wait -= dt) > 0) return;
    this.response = this.queue.shift();
    this.wait = 23 + this.roll() * 19;
    this.progress = 0;
    const night = phase(hour) === 3;
    const event = this.world.event;
    const fleet = this.debris && !this.response;
    if (this.response) this.kind = scenes[this.response];
    else if (this.debris) {
      this.debris = false;
      this.kind = 'shower';
    } else if (this.regional) {
      this.kind = local[event];
      this.regional = false;
    } else this.kind = roaming[(region + Math.floor(this.roll() * roaming.length)) % roaming.length];
    if (this.kind === 'eclipse' && night) this.kind = 'shower';
    if (!this.response && this.kind === this.previous) this.kind = this.kind === 'lights' ? 'arrival' : 'lights';
    this.previous = this.kind;
    this.count++;
    if (this.response) {
      if (this.history & memoryBit(this.response)) return this.count === 1 && this.returning ? 'farReturn' : undefined;
      this.chatter = 55;
      return this.response;
    }
    if (fleet) return;
    if (this.chatter > 0 || (this.count > 1 && this.roll() < 0.56)) return;
    this.chatter = 55;
    if (this.count === 1 && this.returning) return 'farReturn';
    if (night) return 'farNight';
    if (event === 'leviathan' && this.kind === 'flock') return 'farCold';
    if (this.world.vehicle === 'Skimming' && this.kind === 'flock') return 'farTide';
    return chatter[this.kind];
  }
}
