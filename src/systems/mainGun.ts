import type { Branches } from '@/config/UpgradesConfig';
import type { BulletBehaviour, BulletTargetFinder } from '../entities/Bullet';
import { PLAYER_CONFIG } from '../config/playerConfig';
import {
  getMainGunProfile,
  OVERDRIVE_COOLDOWN_STEP,
  WINGMAN,
  type MainGunId,
  type PlayerShotLook,
  type ShipSystems,
} from '../config/shipSystems';
import { resolvePlayerFireCooldownMs } from './chainOverdrive';

interface Point {
  x: number;
  y: number;
}

export interface MainGunVolley {
  /** Null fires the standard bolt (sectors 1-2). */
  gun: MainGunId | null;
  systems: ShipSystems;
  branches?: Branches;
  /** Counts volleys since the run began, so the Wingman fires on every Nth. */
  volleyIndex: number;
  chainMultiplier?: number;
  origin: Point;
  wingman: Point | null;
  /** Unit vector the ship fires along. */
  direction: Point;
  speed: number;
  findTarget: BulletTargetFinder;
  fire(
    x: number,
    y: number,
    velocityX: number,
    velocityY: number,
    behaviour?: BulletBehaviour,
    look?: PlayerShotLook
  ): void;
}

function rotate(direction: Point, degrees: number): Point {
  const radians = (degrees * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return { x: direction.x * cos - direction.y * sin, y: direction.x * sin + direction.y * cos };
}

/** Every fifth volley of a charged gun. */
export const isCharged = (branches: Branches | undefined, volleyIndex: number) =>
  branches?.fireRate === 'burst' && volleyIndex % 5 === 0;

/** Fires one volley of the current main gun, plus the Wingman's shot when it is due. */
export function fireMainGunVolley(volley: MainGunVolley): void {
  const profile = getMainGunProfile(volley.gun);
  const piercing = volley.branches?.damage === 'pierce';
  const charged = isCharged(volley.branches, volley.volleyIndex);
  // Reward a precise lance hit on large hulls. Scatter retains all three
  // pellets against groups, with less burst when the same boss catches them.
  const scale = profile.bossScale ?? 1;
  const behaviour: BulletBehaviour | undefined =
    volley.gun || piercing || charged
      ? {
          pierce: profile.pierce || piercing,
          charged,
          bossScale: scale * (piercing ? 1.15 : 1),
          seekDegreesPerSecond: profile.seekDegreesPerSecond,
          findTarget: profile.seekDegreesPerSecond > 0 ? volley.findTarget : undefined,
        }
      : undefined;

  for (const degrees of profile.spreadDegrees) {
    const heading = degrees === 0 ? volley.direction : rotate(volley.direction, degrees);
    volley.fire(
      volley.origin.x,
      volley.origin.y,
      heading.x * volley.speed,
      heading.y * volley.speed,
      behaviour,
      profile.look
    );
  }

  const synced = volley.systems.late === 'overdrive' && (volley.chainMultiplier ?? 1) >= 3;
  if (volley.wingman && (synced || volley.volleyIndex % WINGMAN.everyNthVolley === 0)) {
    // The drone fires a plain bolt straight ahead, in the standard look, whatever the main gun is.
    volley.fire(
      volley.wingman.x,
      volley.wingman.y - 10,
      volley.direction.x * volley.speed,
      volley.direction.y * volley.speed
    );
  }
}

/**
 * The main gun's cooldown: the ship's fire rate, stretched by the gun's pattern, then shortened by the
 * score chain. Overdrive rewards every chain step; without it only the max chain speeds the gun up.
 */
export function resolveMainGunCooldownMs(
  fireRateMs: number,
  chainMultiplier: number,
  gun: MainGunId | null,
  systems: ShipSystems
): number {
  const patterned = fireRateMs * getMainGunProfile(gun).cooldownScale;
  if (systems.late !== 'overdrive') return resolvePlayerFireCooldownMs(patterned, chainMultiplier);
  const steps = Math.max(0, Math.floor(chainMultiplier) - 1);
  return Math.max(PLAYER_CONFIG.absoluteMinFireRate, patterned * (1 - OVERDRIVE_COOLDOWN_STEP * steps));
}
