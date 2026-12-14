import type { Boss } from '../Boss';
import Phaser from 'phaser';
import type { BossStyle } from '@/config/LevelsConfig';
import { MECHANISMS, bossTextureKey } from '@/config/shipyardSprites';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';
import { prefersReducedMotion } from '@/utils/device';

type Part = (typeof MECHANISMS)[number];
const fittings: Record<BossStyle, { part: Part; colour: number; scale: number }> = {
  barrage: { scale: 1.55, part: 'turret', colour: 0xff6742 },
  bulwark: { scale: 1.8, part: 'plate', colour: 0x76dcff },
  carrier: { scale: 1.72, part: 'door', colour: 0xffbd54 },
  pursuit: { scale: 1.45, part: 'fin', colour: 0xf473ff },
  maelstrom: { scale: 1.8, part: 'rotor', colour: 0xff4779 },
  breaker: { scale: 1.82, part: 'turret', colour: 0xff9a32 },
  gemini: { scale: 1.28, part: 'fin', colour: 0x97eaff },
  harvester: { scale: 1.75, part: 'door', colour: 0x65ffbd },
  architect: { scale: 1.9, part: 'plate', colour: 0xffde81 },
  pressure: { scale: 1.65, part: 'turret', colour: 0xff803e },
};

export function capitalScale(style: BossStyle, width: number, height: number) {
  const span = style === 'gemini' ? 0.27 : 0.36;
  return Math.max(1, Math.min(fittings[style].scale, (width * span) / 88, height / 275));
}

/** Independent hardware above the hull and below bullets. All poses follow the fight clock. */
export class BossVisualRig {
  private readonly pair: Phaser.GameObjects.Image[];
  private readonly wake: Phaser.GameObjects.Image;
  private readonly rotor: Phaser.GameObjects.Image;
  private readonly core: Phaser.GameObjects.Image;
  private readonly charge: Phaser.GameObjects.Image;
  private readonly shield: Phaser.GameObjects.Image;
  private readonly heat: Phaser.GameObjects.Image[];
  private readonly all: Phaser.GameObjects.Image[];
  private readonly steady = prefersReducedMotion();
  private style?: BossStyle;

  constructor(scene: Phaser.Scene) {
    const machine = (part: Part, depth: number) =>
      scene.add.image(0, 0, 'mechanisms', String(MECHANISMS.indexOf(part))).setDepth(depth);
    const light = (frame: string) =>
      scene.add.image(0, 0, PARTICLE_ATLAS, frame).setBlendMode(Phaser.BlendModes.ADD).setDepth(3.18);
    this.pair = [machine('turret', 3.13), machine('turret', 3.13).setFlipX(true)];
    this.wake = light(PARTICLE.glow).setDepth(2.92);
    this.rotor = machine('rotor', 3.14);
    this.core = machine('reactor', 3.15);
    this.charge = light(PARTICLE.glow);
    this.shield = scene.add
      .image(0, 0, 'boss-barrage')
      .setDepth(2.93)
      .setTint(0x69daff)
      .setTintMode(Phaser.TintModes.FILL);
    this.heat = [light(PARTICLE.flare), light(PARTICLE.flare)];
    this.all = [this.wake, ...this.pair, this.rotor, this.core, this.charge, this.shield, ...this.heat];
    this.hide();
  }

  update(
    boss: Boss,
    style: BossStyle,
    time: number,
    windup: number,
    recoil: number,
    shieldActive: boolean,
    target: { x: number; y: number } | null,
    deployedMs: number
  ) {
    const { x, y, phase, hullScale: size, driveDamage: drive, batteryDamage: battery } = boss;
    const damage = 1 - boss.hp / boss.maxHp;
    const list = this.steady || drive < 1 ? 0 : -0.085 * (1 - windup);
    boss.rotation = list;
    const { part, colour } = fittings[style];
    if (style !== this.style) {
      this.style = style;
      this.shield.setTexture(bossTextureKey(style));
      this.wake.setTint(colour);
    }
    const t = this.steady ? 0 : time / 1000;
    const deploy = this.steady ? 1 : Phaser.Math.SmoothStep(deployedMs, 0, 320);
    this.wake
      .setVisible(true)
      .setPosition(x + (drive >= 1 ? size * 18 : 0), y - size * 17)
      .setDisplaySize(size * (112 - 36 * deploy), size * 58)
      .setAlpha((1 - deploy) * 0.84 + (drive >= 1 ? 0.07 : 0.18));
    const kick = this.steady ? 0 : recoil;
    const open = this.steady ? 0 : windup;
    const spinning = style === 'maelstrom';
    const breach = Phaser.Math.Clamp((damage - 0.25) * 1.5, 0, 1);
    const glow = boss.venting ? 0.96 : 0.36 + 0.64 * windup;
    this.charge.setTint(boss.venting ? 0xfff5ac : colour);
    const coreY = y + (style === 'carrier' ? -6 * size : 0);
    this.shield
      .setVisible(shieldActive)
      .setScale(size * (1.055 + 0.015 * Math.sin(t * 5)))
      .setPosition(x, y)
      .setAlpha(0.8 + 0.12 * Math.sin(5 * t));
    this.rotor
      .setVisible(spinning)
      .setPosition(x, y)
      .setScale(size * (1.34 + 0.14 * open))
      .setRotation(t * 1.72);
    this.core
      .setVisible(true)
      .setPosition(x, coreY)
      .setScale(size * (drive >= 1 && (battery >= 1 || boss.venting) ? 1.12 : 0.58 + 0.23 * breach + 0.19 * open))
      .setRotation(-t * 0.68);
    this.charge
      .setVisible(true)
      .setPosition(x, coreY)
      .setDisplaySize(size * (28 + 35 * windup), size * (23 + 22 * windup))
      .setAlpha(glow);
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? -1 : 1;
      const wing = this.pair[i];
      const wear = Math.min(1, i === 0 ? drive : battery);
      const lost = wear === 1;
      const frame = MECHANISMS.indexOf(lost ? 'breach' : part);
      if (Number(wing.frame.name) !== frame) wing.setFrame(String(frame));
      let offset = 24,
        height = 0,
        angle = 0,
        scale = 1;
      switch (style) {
        case 'breaker':
        case 'pressure':
        case 'barrage':
          height = 8 - 5 * kick;
          angle = target
            ? Phaser.Math.Clamp(Math.atan2(x + side * offset * size - target.x, Math.max(1, target.y - y)), -0.78, 0.78)
            : 0;
          break;
        case 'bulwark':
          offset = 24 + 7 * deploy + 4 * open;
          height = 2;
          angle = side * (0.13 + 0.28 * breach);
          scale = 1.22;
          break;
        case 'harvester':
        case 'carrier':
          offset = 27;
          height = 15 - 10 * open;
          scale = 0.68;
          break;
        case 'gemini':
        case 'pursuit':
          offset = 26 + 6 * deploy;
          angle = side * (0.3 + 0.38 * deploy + 0.38 * open);
          scale = 1.24;
          break;
        case 'maelstrom':
          offset = 29;
          height = 2;
          angle = side * t * 2.6;
          scale = 0.72;
          break;
        case 'architect':
          offset = 26 + 5 * open;
          height = -3 * kick;
          angle = side * (0.25 + 0.74 * open);
          scale = 0.92;
          break;
      }
      const px = x + side * size * (lost ? 26 : offset - 14 * (1 - deploy)),
        py = y + size * (lost ? 1 : height) + list * (px - x);
      wing
        .setVisible(true)
        .setPosition(px, py)
        .setRotation((lost ? side * 0.25 : angle) + list)
        .setScale(size * (lost ? 0.88 : scale));
      const heat = this.heat[i];
      const arc = wear * Math.max(0, Math.sin(t * 17 + i) * Math.cos(t * 7));
      heat
        .setVisible(true)
        .setPosition(px, py)
        .setRotation(lost ? 0 : angle)
        .setDisplaySize(size * (14 + 20 * windup), size * (9 + 10 * windup))
        .setTint(lost || wear > 0.6 ? 0xff6319 : windup > 0.74 ? 0xffffff : colour)
        .setAlpha(lost ? 0.34 + 0.44 * arc : Math.min(1, 0.17 + 0.08 * phase + arc + 0.8 * windup + kick));
    }
  }

  hide() {
    for (const object of this.all) object.setVisible(false);
  }
}
