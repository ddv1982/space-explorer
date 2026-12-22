import { prefersReducedMotion } from '@/utils/device';
import Phaser from 'phaser';
import { hullScale } from '@/utils/flightFrame';
import { engineJets } from '../../config/engineJets';
import { FLIGHT_CONFIG } from '../../config/flightConfig';
import type { ShipHullId } from '../../config/shipHulls';
import { PARTICLE, PARTICLE_ATLAS } from './particleTextureFactory';

export interface EngineFlameTarget {
  x: number;
  y: number;
  rotation: number;
  visible: boolean;
  alpha: number;
  depth: number;
  thrustX: number;
  thrustY: number;
  isAlive: boolean;
  hp: number;
  maxHp: number;
  legendary?: boolean;
  hullId?: ShipHullId;
  engineTint?: number;
  coreTint?: number;
  body?: { velocity: { y: number } } | null;
}

/**
 * A steady flame for a ship: a white-hot core at every engine bell in one coloured plume, which flickers and stretches when
 * the ship thrusts forward. It follows its target after every update (also while paused, so a frozen
 * ship keeps burning) and is purely visual.
 */
export class EngineFlame {
  private readonly cores: Phaser.GameObjects.Image[];
  private readonly jets: ReturnType<typeof engineJets>;
  /** How far back the plume starts, and how wide it is against Vanguard's. */
  private readonly tail: number;
  private readonly spread: number;
  private readonly sideJet: Phaser.GameObjects.Image;
  private readonly brakes: Phaser.GameObjects.Image[];
  private readonly halo: Phaser.GameObjects.Image;
  private readonly breaches: Phaser.GameObjects.Image[];
  private readonly plume: Phaser.GameObjects.Image;
  private readonly reducedMotion: boolean;
  private lastDepth = Number.NaN;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly target: EngineFlameTarget,
    private readonly bloomStrength: () => number
  ) {
    const flame = (tint: number, originY: number, frame: string = PARTICLE.glow) =>
      scene.add
        .image(0, 0, PARTICLE_ATLAS, frame)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setTint(tint)
        .setOrigin(0.5, originY);
    this.breaches = [flame(0xff8238, 0.5), flame(0xff4820, 0.5)];
    this.sideJet = flame(0x7ceaff, 0.18);
    this.brakes = [flame(0x94deff, 0.2), flame(0x94deff, 0.2)];
    const engineTint = target.engineTint ?? 0x2f94ff;
    const coreTint = target.coreTint ?? 0xdffbff;
    this.halo = flame(engineTint, 0.42);
    this.plume = flame(engineTint, 0.2);
    this.jets = engineJets(target.hullId ?? 'vanguard');
    this.cores = this.jets.map(() => flame(coreTint, 0.25, PARTICLE.jet));
    this.tail = Math.max(...this.jets.map(([, y]) => y));
    const reach = Math.max(...this.jets.map(([x, , size]) => Math.abs(x) + 1.6 * size));
    this.spread = Math.min(2, Math.max(0.9, reach / 4.8));
    this.reducedMotion = prefersReducedMotion();
    scene.events.on(Phaser.Scenes.Events.PRE_RENDER, this.sync, this);
    this.sync();
  }

  private sync(): void {
    const { target } = this;
    // The jets sit on the drawn hull, which outgrows its hitbox on a wide view.
    const k = hullScale(this.scene.scale);
    const time = this.scene.time.now;
    const flicker = this.reducedMotion ? 1 : 0.85 + 0.15 * Math.sin(time / 31) * Math.sin(time / 19);
    const forward = Phaser.Math.Clamp(-(target.body?.velocity.y ?? 0) / FLIGHT_CONFIG.maxSpeed, 0, 1);
    const firing = target.isAlive && !this.reducedMotion;
    const boost = firing ? Phaser.Math.Clamp(-target.thrustY, 0, 1) : 0;
    const length = (1 + forward * 0.7 + boost * 0.95) * flicker;
    const cos = Math.cos(target.rotation);
    const sin = Math.sin(target.rotation);
    // Vector the nozzles against lateral thrust. The projected drive bells draw
    // closer together as the hull rolls and tuck under the tail on forward thrust.
    const pitch = firing ? Phaser.Math.Clamp(target.thrustY, -1, 1) : 0;
    const nozzleY = k * (this.tail + 1.6 * pitch);
    const roll = 1 - Math.min(0.22, Math.abs(target.rotation) * 3);
    const exhaustAngle = target.rotation + (firing ? Phaser.Math.Clamp(target.thrustX, -1, 1) * 0.14 : 0);
    const tailX = target.x - sin * nozzleY;
    const tailY = target.y + cos * nozzleY;
    const visible = target.isAlive && target.visible && target.alpha > 0.05;
    if (target.depth !== this.lastDepth) {
      this.lastDepth = target.depth;
      const below = target.depth - 0.01;
      const above = target.depth + 0.01;
      this.sideJet.setDepth(below);
      for (const jet of this.brakes) jet.setDepth(below);
      this.halo.setDepth(below);
      this.plume.setDepth(below);
      for (const core of this.cores) core.setDepth(below);
      for (const breach of this.breaches) breach.setDepth(above);
    }

    // A lateral jet fires opposite the applied thrust. On a reversal it switches wings
    // while the hull is still banking in the original direction.
    const side = Math.sign(target.thrustX);
    const power = Math.min(1.6, Math.abs(target.thrustX));
    this.sideJet
      .setVisible(visible && firing && power > 0.05)
      .setPosition(target.x - k * (side * 14 * cos + 8 * sin), target.y - k * (side * 14 * sin - 8 * cos))
      .setDisplaySize(7 * k, 24 * k * power)
      .setRotation(target.rotation + (side * Math.PI) / 2)
      .setAlpha(0.82 * target.alpha);
    const brake = Math.min(1.5, target.thrustY);
    this.brakes.forEach((jet, index) => {
      const offset = index === 0 ? -6 : 6;
      jet
        .setVisible(visible && firing && brake > 0.05)
        .setPosition(target.x + k * (offset * cos + 7 * sin), target.y + k * (offset * sin - 7 * cos))
        .setDisplaySize(5 * k, 19 * k * Math.max(0, brake))
        .setRotation(target.rotation + Math.PI)
        .setAlpha(0.8 * target.alpha);
    });

    const damage = 1 - target.hp / target.maxHp;
    for (let i = 0; i < this.breaches.length; i++) {
      const offset = i === 0 ? -8 : 7;
      this.breaches[i]
        .setVisible(visible && damage > 0.38 + i * 0.28)
        .setPosition(target.x + k * (offset * cos - 9 * sin), target.y + k * (offset * sin + 9 * cos))
        .setDisplaySize(9 * k, k * (8 + 14 * damage * flicker))
        .setRotation(target.rotation)
        .setAlpha(0.88 * target.alpha);
    }
    const bloom = this.bloomStrength();
    this.halo.setVisible(visible && bloom > 0);
    if (this.halo.visible) {
      this.halo
        .setPosition(tailX, tailY)
        .setDisplaySize(k * (36 + 18 * bloom) * this.spread, k * (34 + 20 * length))
        .setRotation(target.rotation)
        .setAlpha(bloom * (0.39 + 0.21 * boost) * target.alpha);
    }
    this.plume
      .setPosition(tailX, tailY)
      .setDisplaySize(17 * k * this.spread, 43 * k * length)
      .setRotation(exhaustAngle)
      .setAlpha(0.5 * target.alpha)
      .setVisible(visible);
    for (let index = 0; index < this.cores.length; index += 1) {
      const [x, y, size] = this.jets[index]!;
      const side = Math.sign(x);
      const across = k * x * roll;
      const aft = k * (y + 1.6 * pitch);
      this.cores[index]!.setPosition(target.x + across * cos - aft * sin, target.y + across * sin + aft * cos)
        .setDisplaySize(4.4 * k * size, (target.legendary ? 35 : 22) * k * length * (0.45 + 0.55 * size))
        .setRotation(exhaustAngle - (target.legendary ? side * 0.11 : 0))
        .setAlpha(target.alpha)
        .setVisible(visible);
    }
  }

  destroy(): void {
    this.scene.events.off(Phaser.Scenes.Events.PRE_RENDER, this.sync, this);
    this.halo.destroy();
    this.plume.destroy();
    this.sideJet.destroy();
    for (const jet of this.brakes) jet.destroy();
    for (const core of this.cores) core.destroy();
    for (const breach of this.breaches) breach.destroy();
  }
}
