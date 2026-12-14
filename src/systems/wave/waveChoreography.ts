import { encounterWidth } from '@/utils/flightFrame';
import type { ChoreographedWaveConfig, EnemyType, WaveFormation } from '@/config/LevelsConfig';

export const CHOREO_LANE_COUNT = 7;

const LANE_MARGIN_RATIO = 0.08;
const DEFAULT_WAVE_SPACING = 56;
const DEFAULT_WAVE_START_Y = -60;
const BONUS_WAVE_START_Y = -40;
const BONUS_WAVE_SPACING = 48;
const WORMHOLE_LEAD_MS = 600;
const MIN_SPAWN_X = 16;
const MAX_WALL_MEMBERS_PER_LANE = 3;
/** Formations spawn above the viewport; telegraph flares are clamped into view so players can read them. */
const MIN_WORMHOLE_TELEGRAPH_Y = 72;

export interface FormationPosition {
  x: number;
  y: number;
}

export function getLaneCenterX(
  laneIndex: number,
  viewportWidth: number,
  laneCount: number = CHOREO_LANE_COUNT
): number {
  const margin = viewportWidth * LANE_MARGIN_RATIO;
  const usableWidth = Math.max(0, viewportWidth - margin * 2);
  const clampedLane = Math.max(0, Math.min(laneCount - 1, laneIndex));

  return margin + ((clampedLane + 0.5) / laneCount) * usableWidth;
}

function clampSpawnX(x: number, viewportWidth: number): number {
  return Math.max(MIN_SPAWN_X, Math.min(viewportWidth - MIN_SPAWN_X, x));
}

export function resolveFormationPositions(
  formation: WaveFormation,
  count: number,
  anchorX: number,
  viewportWidth: number,
  startY: number = DEFAULT_WAVE_START_Y,
  spacing: number = DEFAULT_WAVE_SPACING
): FormationPosition[] {
  const positions: FormationPosition[] = [];
  const total = Math.max(0, Math.round(count));

  switch (formation) {
    case 'crescent': {
      // A concave front sweeps in from the edges, with time to punch through the middle.
      for (let i = 0; i < total; i++) {
        const t = total === 1 ? 0 : (2 * i) / (total - 1) - 1;
        positions.push({ x: viewportWidth * (0.5 + t * 0.38), y: startY - (1 - t * t) * spacing * 2.7 });
      }
      return positions;
    }
    case 'braid': {
      // Interleaving columns compress toward a seam and split apart again.
      for (let i = 0; i < total; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const radius = 0.16 + 0.12 * Math.cos(Math.floor(i / 2) * 1.6);
        positions.push({
          x: clampSpawnX(anchorX + side * viewportWidth * radius, viewportWidth),
          y: startY - i * spacing * 0.68,
        });
      }
      return positions;
    }
    case 'staircase': {
      const reverse = anchorX > viewportWidth / 2;
      for (let i = 0; i < total; i++) {
        const t = (i + 0.5) / total;
        positions.push({ x: viewportWidth * (0.1 + 0.8 * (reverse ? 1 - t : t)), y: startY - i * spacing * 0.85 });
      }
      return positions;
    }
    case 'column': {
      for (let i = 0; i < total; i++) {
        positions.push({ x: clampSpawnX(anchorX, viewportWidth), y: startY - i * spacing });
      }
      return positions;
    }
    case 'line': {
      for (let i = 0; i < total; i++) {
        positions.push({
          x: clampSpawnX(anchorX + (i - (total - 1) / 2) * spacing, viewportWidth),
          y: startY,
        });
      }
      return positions;
    }
    case 'vee': {
      for (let i = 0; i < total; i++) {
        if (i === 0) {
          positions.push({ x: clampSpawnX(anchorX, viewportWidth), y: startY });
          continue;
        }

        const rank = Math.ceil(i / 2);
        const side = i % 2 === 1 ? -1 : 1;
        positions.push({
          x: clampSpawnX(anchorX + side * rank * spacing, viewportWidth),
          y: startY - rank * spacing * 0.8,
        });
      }
      return positions;
    }
    case 'ring': {
      const radius = Math.max(48, (spacing * total) / (Math.PI * 2));
      const centerY = startY - radius;
      for (let i = 0; i < total; i++) {
        const angle = -Math.PI / 2 + (i / total) * Math.PI * 2;
        positions.push({
          x: clampSpawnX(anchorX + Math.cos(angle) * radius, viewportWidth),
          y: centerY + Math.sin(angle) * radius,
        });
      }
      return positions;
    }
    case 'wall': {
      // `anchorX` is the centre of the gap lane. Every other lane is filled, with more members per
      // lane on wide screens so the open lane stays the only clear way through.
      const laneWidth = getLaneCenterX(1, viewportWidth) - getLaneCenterX(0, viewportWidth);
      const perLane = Math.max(1, Math.min(MAX_WALL_MEMBERS_PER_LANE, Math.floor(laneWidth / spacing)));
      for (let lane = 0; lane < CHOREO_LANE_COUNT; lane++) {
        const laneX = getLaneCenterX(lane, viewportWidth);
        if (Math.abs(laneX - anchorX) < 1) continue;
        for (let slot = 0; slot < perLane && positions.length < total; slot++) {
          positions.push({ x: laneX + ((slot + 0.5) / perLane - 0.5) * laneWidth, y: startY });
        }
      }
      return positions;
    }
    case 'echelon': {
      const direction = anchorX < viewportWidth / 2 ? 1 : -1;
      for (let i = 0; i < total; i++) {
        positions.push({ x: clampSpawnX(anchorX + direction * i * spacing, viewportWidth), y: startY - i * spacing });
      }
      return positions;
    }
    case 'pincer': {
      const leftX = getLaneCenterX(0, viewportWidth);
      const rightX = getLaneCenterX(CHOREO_LANE_COUNT - 1, viewportWidth);
      for (let i = 0; i < total; i++) {
        const sideRank = Math.floor(i / 2);
        positions.push({ x: i % 2 === 0 ? leftX : rightX, y: startY - sideRank * spacing });
      }
      return positions;
    }
  }
}

/** Lay out a wave once in its own lanes, then translate and mirror into combat space.
 * Walls and pincers deliberately reach the flanks. Warnings use the same positions. */
export function planWave(
  arena: { width: number; height: number },
  wave: Pick<ChoreographedWaveConfig, 'formation' | 'count' | 'lane' | 'spacing'>,
  mirrored = false,
  startY = DEFAULT_WAVE_START_Y
) {
  const { formation, count, lane = Math.floor(CHOREO_LANE_COUNT / 2), spacing } = wave;
  const width = formation === 'wall' || formation === 'pincer' ? arena.width : encounterWidth(arena);
  const left = (arena.width - width) / 2;
  const anchor = getLaneCenterX(lane, width);
  const positions = resolveFormationPositions(formation, count, anchor, width, startY, spacing);
  const project = (x: number) => left + (mirrored ? width - x : x);
  for (const point of positions) point.x = project(point.x);
  return { positions, anchorX: project(anchor) };
}

interface ChoreographedSpawnedMember {
  active: boolean;
  getDefeatCount(): number;
}

export interface ChoreographedSpawnOptions {
  /** Spawn this member as a gilded Marked Ace (from the wave's aceCount). */
  ace?: boolean;
}

interface TrackedWaveMember {
  member: ChoreographedSpawnedMember;
  defeatCountAtSpawn: number;
}

export interface WaveChoreographerDeps {
  spawn: (
    type: EnemyType,
    x: number,
    y: number,
    options?: ChoreographedSpawnOptions
  ) => ChoreographedSpawnedMember | null;
  emitWarning: (x: number) => void;
  emitWormhole: (x: number, y: number) => void;
  emitEliteWave: () => void;
  getArena: () => { width: number; height: number };
  /** True when this run flips the sector left to right: authored lanes are counted from the other edge. */
  isMirrored?: () => boolean;
}

interface WaveRuntime {
  config: ChoreographedWaveConfig;
  fireAt: number;
  telegraphAt: number;
  telegraph?: { width: number; positions: FormationPosition[] };
  fired: boolean;
  firedAt: number;
  members: TrackedWaveMember[];
  bonusResolved: boolean;
}

export class WaveChoreographer {
  private waves: WaveRuntime[] = [];
  private elapsedMs = 0;

  constructor(private readonly deps: WaveChoreographerDeps) {}

  setSection(waves: ChoreographedWaveConfig[] | undefined): void {
    this.elapsedMs = 0;
    this.waves = (waves ?? []).map((config): WaveRuntime => {
      const fireAt = Math.max(0, config.atMs);
      const telegraphLead = config.telegraph === 'wormhole' ? WORMHOLE_LEAD_MS : 0;

      return {
        config,
        fireAt,
        telegraphAt: fireAt - telegraphLead,
        fired: false,
        firedAt: 0,
        members: [],
        bonusResolved: false,
      };
    });
  }

  /**
   * Advance the section clock by a gameplay delta (ms). Call only from unpaused,
   * unlocked gameplay frames: because the clock is driven by accumulated delta
   * rather than the scene's wall-clock time, pauses and gameplay locks freeze the
   * schedule instead of compressing elapsed waves into a single burst on resume.
   */
  update(delta: number): void {
    this.elapsedMs += Math.max(0, delta);
    const time = this.elapsedMs;

    for (const wave of this.waves) {
      if (!wave.fired) {
        this.maybeTelegraph(wave, time);
        if (time >= wave.fireAt) {
          this.fire(wave, time);
        }
        continue;
      }

      this.resolveBonusIfCleared(wave, time);
    }
  }

  private maybeTelegraph(wave: WaveRuntime, time: number): void {
    if (wave.config.telegraph !== 'wormhole' || wave.telegraph || time < wave.telegraphAt) {
      return;
    }

    const arena = this.deps.getArena();
    const { positions } = planWave(arena, wave.config, this.deps.isMirrored?.());
    wave.telegraph = { width: arena.width, positions };
    for (const position of positions) {
      this.deps.emitWormhole(position.x, Math.max(position.y, MIN_WORMHOLE_TELEGRAPH_Y));
    }
  }

  private fire(wave: WaveRuntime, time: number): void {
    wave.fired = true;
    wave.firedAt = time;

    const aceCount = Math.max(0, wave.config.aceCount ?? 0);
    const warned = new Set<number>();
    // A portal is already visible. Follow its projected position even when a resize
    // would lay out a new formation with different spacing.
    const arena = this.deps.getArena();
    const positions = wave.telegraph?.positions ?? planWave(arena, wave.config, this.deps.isMirrored?.()).positions;
    const scale = wave.telegraph ? arena.width / wave.telegraph.width : 1;
    wave.telegraph = undefined;
    for (const [index, position] of positions.entries()) {
      const x = position.x * scale;
      // Lead members carry the authored ace marks.
      const member = this.deps.spawn(wave.config.type, x, position.y, index < aceCount ? { ace: true } : undefined);
      if (!member) {
        continue;
      }

      wave.members.push({
        member,
        defeatCountAtSpawn: member.getDefeatCount(),
      });
      if (!warned.has(x)) {
        warned.add(x);
        this.deps.emitWarning(x);
      }
    }

    if (wave.config.midBossBeat) {
      this.deps.emitEliteWave();
    }
  }

  private resolveBonusIfCleared(wave: WaveRuntime, time: number): void {
    const bonus = wave.config.bonusWave;
    if (wave.bonusResolved || !bonus || !wave.config.bonusOnClearMs || wave.members.length === 0) {
      return;
    }

    if (wave.members.some(({ member, defeatCountAtSpawn }) => member.getDefeatCount() <= defeatCountAtSpawn)) {
      return;
    }

    wave.bonusResolved = true;
    if (time - wave.firedAt > wave.config.bonusOnClearMs) {
      return;
    }

    const { anchorX, positions } = planWave(
      this.deps.getArena(),
      { formation: 'line', count: bonus.count, lane: wave.config.lane, spacing: BONUS_WAVE_SPACING },
      this.deps.isMirrored?.(),
      BONUS_WAVE_START_Y
    );

    let spawnedAny = false;
    for (const position of positions) {
      if (this.deps.spawn(bonus.type, position.x, position.y)) {
        spawnedAny = true;
      }
    }

    if (spawnedAny) {
      this.deps.emitWarning(anchorX);
    }
  }
}
