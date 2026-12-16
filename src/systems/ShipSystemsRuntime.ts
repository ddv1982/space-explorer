import { getFrameDampingAlpha } from '@/utils/frameDamping';
import { companionX, clampFlightX } from '@/utils/flightFrame';
import { SignatureMeter } from './SignatureMeter';
import type Phaser from 'phaser';
import {
  getNextMainGun,
  MAGNET,
  selectNextShipSystem,
  SPECIAL_GUN_CHARGE,
  WINGMAN,
  type MainGunId,
  type ShipSystems,
  type ShipSystemSlot,
} from '../config/shipSystems';
import { updatePlayerState, type PlayerStateRegistry } from './PlayerState';

/** Speed a pickup falls at when nothing pulls it (matches `PowerUp.spawn`). */
const PICKUP_FALL_SPEED = 60;
/** The drone trails the ship a little, so it reads as a companion and not part of the hull. */
const WINGMAN_FOLLOW = 0.2;
const WINGMAN_DEPTH = 5;

interface Ship {
  x: number;
  y: number;
  isAlive: boolean;
}

type Pickup = Phaser.Physics.Arcade.Sprite;

/** Aegis Wing (Wingman + Dreadnought) intercepts one nearby enemy shot on this cooldown. */
const AEGIS_WING_COOLDOWN_MS = 5000;
const AEGIS_WING_RADIUS_SQUARED = 95 * 95;

interface InterceptableBullet {
  active: boolean;
  x: number;
  y: number;
  kill(): void;
}

export type GunSwapOutcome = 'swapped' | 'low-charge' | 'unavailable';

/**
 * The one owner of the run's current ship systems and main gun during a sector. Everything that depends
 * on them (the gun, the surge, doctrine effects, the HUD) reads them from here, so a change applies at
 * once: Magnet pulls pickups in, Wingman shows its drone, and a special gun runs the
 * `SPECIAL_GUN_CHARGE` meter down. The meter counts gameplay time only, so pause and hit-stop never run it.
 */
export class ShipSystemsRuntime {
  private systems: ShipSystems;
  private drone: Phaser.GameObjects.Image | null = null;
  /** Null flies the standard gun: sectors before `SPECIAL_GUN_CHARGE.fromLevel`. */
  private gun: MainGunId | null;
  private readonly homeGun: MainGunId;
  private gunCharge = 1;
  private aegisCooldownMs = 0;
  signature = new SignatureMeter();
  capacitor = false;
  resonance = false;
  circuits = false;
  campaign = false;
  onGraze?: () => void;
  onSurgePulse?: () => void;
  /** The first sector with special guns points at the swap key until the player's first swap there. */
  private swapHintPending: boolean;

  constructor(
    private readonly scene: Pick<Phaser.Scene, 'add' | 'scale'> & { registry: PlayerStateRegistry },
    private readonly ship: Ship,
    private readonly pickups: Phaser.Physics.Arcade.Group,
    systems: ShipSystems,
    level: number,
    homeGun: MainGunId = 'lance',
    private readonly aegis?: {
      getEnemyBullets: () => Iterable<InterceptableBullet>;
      onIntercept: (x: number, y: number) => void;
    }
  ) {
    this.systems = systems;
    this.homeGun = homeGun;
    this.gun = level >= SPECIAL_GUN_CHARGE.fromLevel ? homeGun : null;
    this.swapHintPending = level === SPECIAL_GUN_CHARGE.fromLevel;
    this.syncDrone();
  }

  get wingman() {
    return this.drone;
  }

  getSystems(): ShipSystems {
    return this.systems;
  }

  getGun(): MainGunId | null {
    return this.gun;
  }

  getHomeGun(): MainGunId {
    return this.homeGun;
  }

  /** The special-gun meter, 0 empty to 1 full. */
  getGunCharge(): number {
    return this.gunCharge;
  }

  /** True until the first successful swap of the first sector with special guns; false everywhere else. */
  isSwapHintPending(): boolean {
    return this.swapHintPending;
  }

  /** Steps through the three guns. Leaving the home gun needs `minToLeaveLance` charge. */
  trySwapGun(): GunSwapOutcome {
    if (this.gun === null) return 'unavailable';
    if (this.gun === this.homeGun && this.gunCharge < SPECIAL_GUN_CHARGE.minToLeaveLance) return 'low-charge';
    this.gun = getNextMainGun(this.gun);
    this.swapHintPending = false;
    return 'swapped';
  }

  /**
   * Runs the meter for one gameplay frame: a special gun drains it, the home gun refills it. Returns true
   * on the frame an empty meter hands the gun back to the home gun.
   */
  updateGunCharge(deltaMs: number): boolean {
    if (this.gun === null) return false;
    if (this.gun === this.homeGun) {
      this.gunCharge = Math.min(
        1,
        this.gunCharge +
          (deltaMs / SPECIAL_GUN_CHARGE.refillMs) *
            (this.systems.late === 'overdrive' ? 0.7 : 1) *
            (this.capacitor ? 1.18 : 1) *
            (this.circuits ? 1.25 : 1)
      );
      return false;
    }
    this.gunCharge = Math.max(0, this.gunCharge - deltaMs / SPECIAL_GUN_CHARGE.drainMs);
    if (this.gunCharge > 0) return false;
    this.gun = this.homeGun;
    return true;
  }

  adjustCharge(amount: number) {
    if (this.gun !== null) this.gunCharge = Math.min(1, Math.max(0, this.gunCharge + amount));
  }

  /** An enemy destroyed tops the meter up, but only while on the home gun. */
  recordKill(): void {
    this.signature.gain(0.018);
    if (this.gun === this.homeGun) this.adjustCharge(SPECIAL_GUN_CHARGE.perKill);
  }

  /** A respawn starts over on the home gun with a full meter. */
  resetGunCharge(): void {
    if (this.gun !== null) this.gun = this.homeGun;
    this.gunCharge = 1;
  }

  /**
   * Moves a picked slot to its next option and keeps the change for the next sector and for saves. The
   * pause panel calls this for support and doctrine.
   */
  cycleSystem(slot: ShipSystemSlot): void {
    const previous = this.systems;
    const next = selectNextShipSystem(previous, slot);
    this.systems = next;
    updatePlayerState(this.scene.registry, { systems: next });
    // Pickups the magnet was pulling go back to falling instead of drifting on forever.
    if (previous.support === 'magnet' && next.support !== 'magnet') this.releasePickups();
    this.syncDrone();
  }

  update(deltaMs = 16): void {
    if (this.aegisCooldownMs > 0) this.aegisCooldownMs = Math.max(0, this.aegisCooldownMs - deltaMs);
    if (this.drone) {
      this.drone.setVisible(this.ship.isAlive);
      const { scale } = this.scene;
      const follow = getFrameDampingAlpha(WINGMAN_FOLLOW, deltaMs);
      const x = companionX(scale, this.ship.x, WINGMAN.offsetX);
      this.drone.x = clampFlightX(scale, this.drone.x + (x - this.drone.x) * follow, 14);
      this.drone.y = Math.min(
        scale.height - 14,
        this.drone.y + (this.ship.y + WINGMAN.offsetY - this.drone.y) * follow
      );
      if (this.ship.isAlive && this.systems.late === 'bulwark' && this.aegis && this.aegisCooldownMs <= 0) {
        this.interceptForAegisWing();
      }
    }
    if (this.systems.support === 'magnet' || this.resonance) this.pullPickups();
  }

  private interceptForAegisWing(): void {
    if (!this.drone || !this.aegis) return;
    for (const bullet of this.aegis.getEnemyBullets()) {
      if (!bullet.active) continue;
      const dx = bullet.x - this.drone.x;
      const dy = bullet.y - this.drone.y;
      if (dx * dx + dy * dy <= AEGIS_WING_RADIUS_SQUARED) {
        bullet.kill();
        this.aegisCooldownMs = AEGIS_WING_COOLDOWN_MS;
        this.aegis.onIntercept(bullet.x, bullet.y);
        return;
      }
    }
  }

  private syncDrone(): void {
    if (this.systems.support !== 'wingman') {
      this.drone?.destroy();
      this.drone = null;
    } else if (!this.drone) {
      this.drone = this.scene.add
        .image(companionX(this.scene.scale, this.ship.x, WINGMAN.offsetX), this.ship.y + WINGMAN.offsetY, 'helper-ship')
        .setScale(0.7)
        .setDepth(WINGMAN_DEPTH);
    }
  }

  private pullPickups(): void {
    const radius = this.resonance
      ? this.systems.support === 'magnet'
        ? MAGNET.radius * 1.25
        : MAGNET.radius * 0.62
      : MAGNET.radius;
    for (const child of this.pickups.children) {
      const pickup = child as Pickup;
      if (!pickup.active) continue;
      const dx = this.ship.x - pickup.x;
      const dy = this.ship.y - pickup.y;
      const distance = Math.hypot(dx, dy);
      if (!this.ship.isAlive || distance > radius || distance < 1) {
        pickup.setVelocity(0, PICKUP_FALL_SPEED);
      } else {
        pickup.setVelocity((dx / distance) * MAGNET.pullSpeed, (dy / distance) * MAGNET.pullSpeed);
      }
    }
  }

  private releasePickups(): void {
    for (const child of this.pickups.children) {
      const pickup = child as Pickup;
      if (pickup.active) pickup.setVelocity(0, PICKUP_FALL_SPEED);
    }
  }
}
