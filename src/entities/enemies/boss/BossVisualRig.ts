import Phaser from 'phaser';
import type { BossStyle } from '@/config/LevelsConfig';
import { MECHANISMS } from '@/config/shipyardSprites';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';
import { prefersReducedMotion } from '@/utils/device';

type Part = (typeof MECHANISMS)[number];
const fittings: Record<BossStyle, { part: Part; colour: number }> = {
  barrage: { part: 'turret', colour: 0xff6742 },
  bulwark: { part: 'plate', colour: 0x76dcff },
  carrier: { part: 'door', colour: 0xffbd54 },
  pursuit: { part: 'fin', colour: 0xf473ff },
  maelstrom: { part: 'rotor', colour: 0xff4779 },
  breaker: { part: 'turret', colour: 0xff9a32 },
  gemini: { part: 'fin', colour: 0x97eaff },
  harvester: { part: 'door', colour: 0x65ffbd },
  architect: { part: 'reactor', colour: 0xffde81 },
  pressure: { part: 'reactor', colour: 0xff803e },
};

/** Independent hardware above the hull and below bullets. All poses follow the fight clock. */
export class BossVisualRig {
  private readonly pair: Phaser.GameObjects.Image[];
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
    this.rotor = machine('rotor', 3.14);
    this.core = machine('reactor', 3.15);
    this.charge = light(PARTICLE.glow);
    this.shield = light(PARTICLE.ring).setTint(0x75ddff).setDisplaySize(116, 84);
    this.heat = [light(PARTICLE.flare), light(PARTICLE.flare)];
    this.all = [...this.pair, this.rotor, this.core, this.charge, this.shield, ...this.heat];
    this.hide();
  }

  update({
    x,
    y,
    time,
    phase,
    style,
    driveLost,
    batteryLost,
    shieldActive,
    windup,
    recoil,
    damage,
  }: {
    x: number;
    y: number;
    time: number;
    phase: number;
    style: BossStyle;
    driveLost: boolean;
    batteryLost: boolean;
    shieldActive: boolean;
    windup: number;
    recoil: number;
    damage: number;
  }) {
    const { part, colour } = fittings[style];
    if (style !== this.style) {
      this.style = style;
      for (const wing of this.pair) wing.setFrame(String(MECHANISMS.indexOf(part)));
      this.charge.setTint(colour);
    }
    const t = this.steady ? 0 : time / 1000;
    const deploy = this.steady ? 1 : Phaser.Math.Clamp((y + 12) / 92, 0, 1);
    const kick = this.steady ? 0 : recoil;
    const open = this.steady ? 0 : windup;
    const spinning = style === 'maelstrom';
    const breach = Phaser.Math.Clamp((damage - 0.25) * 1.5, 0, 1);
    const glow = 0.36 + 0.64 * windup;
    const coreY = y + (style === 'carrier' ? -6 : 0);
    this.shield
      .setVisible(shieldActive)
      .setPosition(x, y)
      .setAlpha(0.8 + 0.12 * Math.sin(5 * t));
    this.rotor
      .setVisible(spinning)
      .setPosition(x, y)
      .setScale(1.34 + 0.14 * open)
      .setRotation(t * 1.72);
    this.core
      .setVisible(true)
      .setPosition(x, coreY)
      .setScale(driveLost && batteryLost ? 1.18 : 0.58 + 0.23 * breach + 0.19 * open)
      .setRotation(-t * 0.68);
    this.charge
      .setVisible(true)
      .setPosition(x, coreY)
      .setDisplaySize(28 + 35 * windup, 23 + 22 * windup)
      .setAlpha(glow);
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? -1 : 1;
      const wing = this.pair[i];
      if (i === 0 ? driveLost : batteryLost) {
        wing.setVisible(false);
        this.heat[i].setVisible(false);
        continue;
      }
      let offset = 24,
        height = 0,
        angle = 0,
        scale = 1;
      switch (style) {
        case 'breaker':
        case 'barrage':
          offset = 24;
          height = 8 - 5 * kick;
          angle = side * (0.2 + 0.22 * Math.sin(t * 2.7)) * (1 - open);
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
        case 'pressure':
          offset = 18 + 7 * open;
          height = 4 - 4 * kick;
          angle = side * t;
          scale = 0.71 + 0.33 * open;
          break;
      }
      const px = x + side * (offset - 10 * (1 - deploy)),
        py = y + height;
      wing.setVisible(true).setPosition(px, py).setRotation(angle).setScale(scale);
      const heat = this.heat[i];
      const arc = breach * Math.max(0, Math.sin(t * 17 + i) * Math.cos(t * 7));
      heat
        .setVisible(true)
        .setPosition(px, py + (style === 'barrage' ? 12 : 0))
        .setDisplaySize(14 + 20 * windup, 9 + 10 * windup)
        .setTint(windup > 0.74 ? 0xffffff : arc > 0.25 ? 0xff691e : colour)
        .setAlpha(Math.min(1, 0.17 + 0.08 * phase + arc + 0.8 * windup + kick));
    }
  }

  hide() {
    for (const object of this.all) object.setVisible(false);
  }
}
