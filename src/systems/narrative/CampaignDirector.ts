import type { Line } from '@/config/story/chapters';
import { getPlayerState, updatePlayerState, type PlayerStateRegistry, type PlayerStateData } from '../PlayerState';
import { storyFlight } from '../expedition/modes';
import { allied, resolution, rescued, rescueCall } from './consequences';

interface Radio {
  post(line: Line, ttl?: number, urgent?: boolean): void;
  cancel(line: Line): void;
}

/** One sector. Combat reports what happened and owns the on-screen response.
 * Only durable consequences go to the run registry. Recreate this on checkpoint load. */
export class CampaignDirector {
  private state: PlayerStateData;
  private readonly level: number;
  private readonly story: boolean;
  private aceAvailable: boolean;
  private repairAvailable: boolean;
  readonly distress: boolean;

  constructor(
    private registry: PlayerStateRegistry,
    private radio?: Radio
  ) {
    const state = getPlayerState(registry);
    const { level } = state;
    this.level = level;
    this.state = state;
    this.story = storyFlight(state.voyage);
    this.aceAvailable =
      this.story && [3, 6, 9, 11].includes(level) && state.korven !== 'defeated' && state.korven !== 'ally';
    this.repairAvailable = this.story && level === 7 && rescued(this.rescues, 2) && !state.halcyonRepaired;
    this.distress = this.story && level === 12 && !state.veyra;
  }
  private record(changes: Partial<PlayerStateData>) {
    this.state = updatePlayerState(this.registry, changes);
  }
  private get rescues() {
    return this.state.rescues ?? 0;
  }
  get freed() {
    return this.state.freed ?? 0;
  }
  get allied() {
    return this.level >= 4 && allied(this.rescues, this.state.truce);
  }
  get escortAvailable() {
    return this.allied && this.state.veyra !== 'withdrew' && !(this.level === 12 && this.state.veyra === 'towed');
  }
  get canSpare() {
    return this.story && !this.state.truce;
  }
  get priorDuel() {
    return !!this.state.duels;
  }
  get meridian() {
    return this.story && this.level === 11 && rescued(this.rescues, 6);
  }
  get loyal() {
    return this.level === 14 && this.state.veyra === 'rescued';
  }
  get orison() {
    return this.story && rescued(this.rescues, 9);
  }

  get pattern() {
    return this.state.pattern;
  }
  report(pattern: PlayerStateData['pattern']) {
    if (this.story) {
      if (this.state.ferry === 'searching') this.ferry(false);
      this.record({ pattern });
    }
  }
  get defector() {
    return !!this.state.defector;
  }
  sparePilot(korven: boolean) {
    if (korven) {
      this.record({ korven: 'ally' });
      this.radio?.post('respect', 7500, true);
    } else this.record({ defector: true });
  }
  get namedCrew() {
    return rescueCall(this.level, this.rescues);
  }
  get splitConvoy() {
    return (
      this.story &&
      this.level === 6 &&
      (this.state.ferry === 'searching' || (!this.state.ferry && !rescued(this.rescues, 6)))
    );
  }
  ferry(safe: boolean) {
    if (!this.splitConvoy) return;
    this.record({ ferry: safe ? 'safe' : 'missing' });
    if (safe) this.radio?.post('larkSafe', 7000, true);
  }
  mark(kind: 'convoys' | 'wrecks' | 'flagships') {
    const bit = 1 << (this.level - 1),
      mask = this.state[kind] ?? 0;
    if (this.story && !(mask & bit)) this.record({ [kind]: mask | bit });
  }
  convoy() {
    this.mark('convoys');
    if (this.splitConvoy) {
      this.record({ ferry: 'searching' });
      if (this.namedCrew) this.radio?.post('twoShips', 8000, true);
      return;
    }
    const crew = this.namedCrew;
    if (crew) this.radio?.post(crew, 7000);
  }
  saveTransport(wingman: boolean) {
    if (this.level === 6) this.radio?.cancel('twoShips');
    const bit = 1 << (this.level - 1);
    if (this.rescues & bit) return false;
    const crew = this.namedCrew;
    this.record({ rescues: this.rescues | bit });
    if (crew) {
      this.radio?.cancel(crew);
      this.radio?.post(crew === 'meridian' && wingman ? 'meridianWing' : `${crew}Safe`, 8500, true);
    }
    return true;
  }
  claimRepair() {
    if (!this.repairAvailable) return false;
    this.repairAvailable = false;
    this.record({ halcyonRepaired: true });
    this.radio?.post('halcyonAid');
    return true;
  }
  freeCalf(bit: number) {
    if (this.freed & bit) return false;
    this.record({ freed: this.freed | bit });
    return true;
  }
  defeatRival() {
    this.record({ duels: (this.state.duels ?? 0) | (1 << (this.level - 1)) });
  }
  spareRival() {
    this.record({ truce: true });
    this.radio?.post('spared', 6000, true);
  }
  escortArrived() {
    if (this.level === 14 && this.state.veyra) this.radio?.post('return', 6500, true);
    else if (this.level === 4 || this.level === 8) this.radio?.post('escort', 6500, true);
  }
  resolveDistress(safe: boolean) {
    const tow = !safe && rescued(this.rescues, 5);
    this.record({ veyra: safe ? 'rescued' : tow ? 'towed' : 'withdrew' });
    this.radio?.post(safe ? 'saved' : tow ? 'repair' : 'retreat', 6800, true);
    return tow;
  }
  launchAce() {
    if (!this.aceAvailable) return;
    this.aceAvailable = false;
    const prior = this.state.korven;
    this.record({ korven: 'escaped' });
    const remembers = this.level === 3 && this.state.voyage?.memory?.korven;
    this.radio?.post(
      remembers ? 'againKorven' : prior === 'wounded' ? 'vengeance' : prior ? 'shadow' : 'contact',
      7500
    );
    return prior === 'wounded' ? 'repaired' : 'ready';
  }
  aceOutcome(korven: 'wounded' | 'defeated') {
    this.record({ korven });
    if (korven === 'defeated') this.radio?.post('lost', 5000, true);
  }
}

export function reply(state: PlayerStateData): Line | undefined {
  if (state.level === 7 && state.ferry) {
    const meridian = rescued(state.rescues ?? 0, 6);
    return state.ferry === 'safe' ? (meridian ? 'rollCall' : 'emptySeat') : meridian ? 'emptySeat' : 'noReply';
  }
  if (state.level === 14) return resolution(state).id === 'dawn' ? 'bridge' : 'reckoning';
  if (state.level === 9 && state.systems.late)
    return ({ overdrive: 'hunter', bulwark: 'armour', salvager: 'ghost' } as const)[state.systems.late];
  if (state.level === 2) return 'repeat';
  if (state.level === 3 && state.rescues) return 'detour';
  if (state.level === 5) return state.rescues ? 'instinct' : 'empty';
  if (state.level === 13) return 'calves';
  if (state.level === 4) {
    if (state.truce) return 'trust';
    if (state.duels) return 'history';
  }
  if (state.level === 6 && allied(state.rescues ?? 0, state.truce)) return 'bastion';
  if (state.level === 6 && state.rescues) return 'daughter';
  if (state.level === 8 && allied(state.rescues ?? 0, state.truce)) return 'dark';
  if (state.level === 10 && state.duels && !state.truce) return 'peace';
  if (state.level === 12 && state.passages) return 'reverse';
}
