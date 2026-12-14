import Phaser from 'phaser';
import { getViewportBounds } from '../../utils/layout';
import type { ChainState } from '../ScoreManager';
import { isMaxChainMultiplier } from '../chainOverdrive';

export const CHAIN_READOUT_COLOR = '#ffd76a';
export const CHAIN_OVERDRIVE_READOUT_COLOR = '#ffedbe';

export interface ChainReadout {
  label: string;
  color: string;
}

export function resolveChainReadout(chainState: ChainState): ChainReadout {
  if (chainState.multiplier <= 1) {
    return { label: '', color: CHAIN_READOUT_COLOR };
  }

  const overdrive = isMaxChainMultiplier(chainState.multiplier);
  return {
    label: `x${chainState.multiplier} CHAIN ${chainState.chain}${overdrive ? ' · OVERDRIVE' : ''}`,
    color: overdrive ? CHAIN_OVERDRIVE_READOUT_COLOR : CHAIN_READOUT_COLOR,
  };
}

const EDGE_INSET = 16;
/** Below this width the centre rail cannot sit between the two corner clusters. */
const COMPACT_WIDTH = 600;

export const HULL_CELL_HEIGHT = 10;
export const SURGE_BAR_HEIGHT = 3;
export const RESERVE_ICON_HEIGHT = 9;
export const BOSS_BAR_HEIGHT = 12;
export const GUN_CHARGE_BAR_HEIGHT = 4;
/** Room the gun name takes before the charge bar starts; fits `SEEKERS`. */
const GUN_NAME_WIDTH = 64;
/** Clears the left cluster's plate, which reaches 9px past the hull meter. */
const GUN_HINT_GAP = 16;

/**
 * Where every HUD instrument sits. Two floating clusters hold the top corners (hull, surge, shields,
 * reserve ships and, from sector 3, the gun and its charge on the left; score and chain on the right) and
 * a flight-vector rail runs along the top: between the clusters on wide viewports, edge to edge above
 * them on phones.
 */
export interface HudLayoutMetrics {
  left: number;
  top: number;
  width: number;
  height: number;
  right: number;
  bottom: number;
  centerX: number;
  centerY: number;
  compact: boolean;
  hullX: number;
  hullWidth: number;
  hullLabelY: number;
  hullCellsY: number;
  surgeY: number;
  reserveY: number;
  reserveIconsX: number;
  /** The gun row under the reserve ships: its name, then the special-gun charge bar. */
  gunY: number;
  gunBarX: number;
  gunBarWidth: number;
  /** The first-swap hint, just outside the left cluster on the gun row. */
  gunHintX: number;
  /** Bottom of the left cluster: under the gun row when it shows, else under the reserve ships. */
  hullClusterBottom: number;
  scoreRight: number;
  scoreLabelY: number;
  scoreY: number;
  /** Sector number and level name: over the rail when wide, under the score when compact. */
  sectorX: number;
  sectorY: number;
  sectorOriginX: number;
  levelX: number;
  levelY: number;
  chainX: number;
  chainY: number;
  chainOriginX: number;
  progressX: number;
  progressY: number;
  progressWidth: number;
  progressHeight: number;
  bossBarX: number;
  bossBarY: number;
  bossBarWidth: number;
  bossNameY: number;
  announcementY: number;
  announcementExitY: number;
  announcementMaxWidth: number;
}

export function getLayoutMetrics(scene: Phaser.Scene, gunRow: boolean): HudLayoutMetrics {
  const viewport = getViewportBounds(scene);
  const compact = viewport.width < COMPACT_WIDTH;
  const clusterTop = viewport.top + (compact ? 22 : 12);
  const hullX = viewport.left + EDGE_INSET;
  const hullWidth = Math.round(Phaser.Math.Clamp(viewport.width * 0.2, 140, 210));
  const hullCellsY = clusterTop + 17;
  const surgeY = hullCellsY + HULL_CELL_HEIGHT + 4;
  const reserveY = surgeY + SURGE_BAR_HEIGHT + 7;
  const gunY = reserveY + RESERVE_ICON_HEIGHT + 8;
  const hullClusterBottom = gunRow ? gunY + RESERVE_ICON_HEIGHT : reserveY + RESERVE_ICON_HEIGHT;
  const scoreRight = viewport.right - EDGE_INSET;
  const progressWidth = compact
    ? viewport.width - EDGE_INSET * 2
    : Math.round(Phaser.Math.Clamp(viewport.width * 0.32, 220, 360));
  const progressX = viewport.left + (viewport.width - progressWidth) / 2;
  const bossBarWidth = Math.round(Phaser.Math.Clamp(viewport.width - 80, 220, 520));

  return {
    ...viewport,
    compact,
    hullX,
    hullWidth,
    hullLabelY: clusterTop,
    hullCellsY,
    surgeY,
    reserveY,
    reserveIconsX: hullX + 32,
    gunY,
    gunBarX: hullX + GUN_NAME_WIDTH,
    gunBarWidth: hullWidth - GUN_NAME_WIDTH - 4,
    gunHintX: hullX + hullWidth + GUN_HINT_GAP,
    hullClusterBottom,
    scoreRight,
    scoreLabelY: clusterTop,
    scoreY: compact ? clusterTop - 3 : clusterTop + 11,
    sectorX: compact ? scoreRight : progressX,
    sectorY: compact ? clusterTop + 23 : viewport.top + 10,
    sectorOriginX: compact ? 1 : 0,
    levelX: compact ? scoreRight : progressX + progressWidth,
    levelY: compact ? clusterTop + 36 : viewport.top + 9,
    chainX: compact ? hullX : scoreRight,
    chainY: compact ? hullClusterBottom + 10 : clusterTop + 44,
    chainOriginX: compact ? 0 : 1,
    progressX,
    progressY: viewport.top + (compact ? 9 : 28),
    progressWidth,
    progressHeight: compact ? 3 : 4,
    bossBarX: viewport.left + (viewport.width - bossBarWidth) / 2,
    bossBarY: viewport.bottom - 30,
    bossBarWidth,
    bossNameY: viewport.bottom - 43,
    announcementY: viewport.centerY - 60,
    announcementExitY: viewport.centerY - 100,
    announcementMaxWidth: viewport.width - EDGE_INSET * 2,
  };
}

/**
 * Quantize meter redraws to visible pixels while still drawing endpoint
 * transitions exactly once. In particular, a settled empty meter must not
 * clear its Graphics object again on every gameplay frame.
 */
export function shouldRenderMeterRatio(currentRatio: number | null, nextRatio: number, renderStep: number): boolean {
  if (currentRatio === null) {
    return true;
  }
  if (currentRatio === nextRatio) {
    return false;
  }

  return nextRatio === 0 || nextRatio === 1 || Math.abs(nextRatio - currentRatio) >= renderStep;
}
