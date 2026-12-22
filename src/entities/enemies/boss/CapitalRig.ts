import Phaser from 'phaser';
import type { Boss } from '../Boss';
import { fleetCatalog } from '@/config/fleetCatalog';
import type { BossStyle } from '@/config/LevelsConfig';
import { bossTextureKey } from '@/config/shipyardSprites';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';
import { prefersReducedMotion } from '@/utils/device';
import { poseWing } from './hull';

/** Live wings and lights of a capital ship. The Boss sprite itself draws the core. */
export class CapitalRig {
  readonly wings: Phaser.GameObjects.Image[];
  private readonly wake: Phaser.GameObjects.Image;
  private readonly core: Phaser.GameObjects.Image;
  private readonly shield: Phaser.GameObjects.Image;
  private readonly lamps: Phaser.GameObjects.Image[];
  private readonly all: Phaser.GameObjects.Image[];
  private readonly steady = prefersReducedMotion();
  private phase = 1;
  private changeTime = 0;

  constructor(scene: Phaser.Scene) {
    const light = (frame: string, depth: number) =>
      scene.add.image(0, 0, PARTICLE_ATLAS, frame).setBlendMode(Phaser.BlendModes.ADD).setDepth(depth);
    this.wings = [0, 1].map(() => scene.add.image(0, 0, 'mechanisms', '0').setDepth(3.05).setLighting(true));
    this.wake = light(PARTICLE.glow, 2.9);
    this.core = light(PARTICLE.glow, 3.18);
    this.shield = light(PARTICLE.shield, 3.17);
    this.lamps = [0, 1].map(() => light(PARTICLE.flare, 3.18));
    this.all = [...this.wings, this.wake, this.core, this.shield, ...this.lamps];
    this.hide();
  }

  update(boss: Boss, style: BossStyle, time: number, windup: number, recoil: number, shielded: boolean) {
    const { capital, colour } = fleetCatalog.fittings[style];
    if (!capital) return;
    const { x, y, hullScale: size, phase } = boss;
    if (phase !== this.phase) {
      this.phase = phase;
      this.changeTime = time;
    }
    const t = this.steady ? 0 : time / 1000;
    const damage = 1 - boss.hp / boss.maxHp;
    // Losing a wing pulls the hull over until the next volley steadies it.
    const list = this.steady ? 0 : (Number(boss.batteryLost) - Number(boss.driveLost)) * 0.05 * (1 - windup);
    boss.rotation = list + (this.steady ? 0 : 0.012 * Math.sin(t * 1.1));
    const pose = { x, y, scale: size, rotation: boss.rotation };
    const change = this.steady || phase === 1 ? 1 : Math.min(1, (time - this.changeTime) / 900);
    const flare = Math.sin(change * Math.PI) * 0.16;
    const texture = bossTextureKey(style);
    for (const [i, wing] of this.wings.entries()) {
      const side = i ? 1 : -1;
      const wear = Math.min(1, i ? boss.batteryDamage : boss.driveDamage);
      const lost = wear >= 1;
      wing.setVisible(!lost);
      const lamp = this.lamps[i];
      const [gx, gy] = lost ? capital.joints[i] : capital.guns[i];
      // Bare structure sparks at the stump.
      const arc = this.steady ? wear * 0.4 : wear * Math.max(0, Math.sin(t * 17 + i * 2) * Math.cos(t * 7));
      lamp
        .setVisible(true)
        .setPosition(x + gx * size, y + gy * size - (lost || !i ? 0 : recoil * 3 * size))
        .setDisplaySize(size * (lost ? 15 : 9 + 15 * windup), size * (lost ? 11 : 9 + 12 * windup))
        .setTint(lost || wear > 0.6 ? 0xff6319 : i ? colour : 0x7fe3ff)
        .setAlpha(lost ? 0.3 + 0.5 * arc : Math.min(1, 0.12 + arc * 0.7 + 0.8 * windup + recoil * 0.6));
      if (lost) continue;
      if (wing.texture.key !== texture) wing.setTexture(texture, String(i + 1));
      const breathe = this.steady ? 0 : 0.014 * Math.sin(t * 1.3 + 0.6);
      poseWing(wing, pose, capital.joints[i], side * (breathe - windup * 0.045 + recoil * 0.035 - flare));
      wing.setTint(boss.tintTopLeft).setTintMode(boss.tintMode);
    }
    const [cx, cy] = capital.core;
    const pulse = this.steady ? 0 : 0.06 * Math.sin(t * 4.2);
    const glow = boss.venting ? 1 : 0.3 + pulse + 0.32 * damage + 0.5 * windup;
    this.core
      .setVisible(true)
      .setPosition(x + cx * size, y + cy * size)
      .setDisplaySize(size * (22 + 16 * windup + 8 * damage), size * (22 + 16 * windup + 8 * damage))
      .setTint(boss.venting ? 0xfff5ac : colour)
      .setAlpha(Math.min(1, glow));
    // A warm halo lifts the silhouette off dark ground.
    this.wake
      .setVisible(true)
      .setPosition(x, y - size * 4)
      .setDisplaySize(size * 122, size * 84)
      .setTint(colour)
      .setAlpha(0.2 + 0.08 * damage);
    this.shield
      .setVisible(shielded)
      .setPosition(x, y)
      .setDisplaySize(size * 98, size * 76)
      .setTint(0x69daff)
      .setAlpha(0.62 + (this.steady ? 0 : 0.1 * Math.sin(5 * t)));
  }

  hide() {
    this.phase = 1;
    for (const object of this.all) object.setVisible(false);
  }
}
