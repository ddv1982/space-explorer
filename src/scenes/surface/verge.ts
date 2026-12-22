import Phaser from 'phaser';
import { gates } from '@/config/gates';
import { verges } from '@/config/verges';
import { trails } from '@/config/trails';
import { circumference, landings, offsetTo, westEdge } from '@/systems/exploration/survey';
import { terrain } from '@/systems/exploration/terrain';
import type { Rover } from '@/systems/exploration/rover';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';
import { createSeededRandom } from '@/utils/seededRandom';
import type { Light } from './light';

const STEP = 210;
const STANDING = 3;
/** Feet of the standing frames, as a share of their height. */
const FEET = 38 / 40;

interface Plant {
  x: number;
  y: number;
  kind: number;
  size: number;
  closer: number;
  flip: boolean;
  lean: number;
}

/** The same roadside on every visit. Nothing stands where the pilot has to look: pads, sites and the wonder stay clear. */
export function plantVerge(rover: Pick<Rover, 'world'>, sites: number[]) {
  const { world } = rover;
  const random = createSeededRandom(world.title + ' verge');
  const { span } = trails[world.event];
  const afloat = world.vehicle === 'Skimming';
  const plants: Plant[] = [];
  for (let slot = 0; slot < circumference / STEP - 1; slot++) {
    const x = westEdge + (slot + 0.2 + random() * 0.6) * STEP;
    const roll = random(),
      scale = random(),
      drop = random(),
      flip = random() > 0.5,
      lean = random() - 0.5;
    if ([...sites, ...landings].some((site) => Math.abs(offsetTo(x, site)) < 190)) continue;
    if (x > span[0] - 60 && x < span[1] + 60) continue;
    const gate = gates[world.event];
    if (gate && Math.abs(offsetTo(x, gate.x)) < 330) continue;
    const buried = !afloat && roll > 0.55;
    const kind = buried ? STANDING + (slot % 2) : Math.floor((roll / (afloat ? 1 : 0.55)) * 2.999);
    plants.push({
      x,
      // Standing things keep their heads below the wheels. Buried ones sit deeper in the cut face.
      y: terrain(world, x) - (buried ? 104 + 64 * drop : 74 + 26 * drop),
      kind,
      size: buried ? 118 + 74 * scale : 108 + 44 * scale,
      closer: buried ? 1 : 1.05 + 0.05 * drop,
      flip,
      lean: buried ? lean * 1.6 : lean * 0.12,
    });
  }
  return plants;
}

export function verge(scene: Phaser.Scene, rover: Rover, sites: number[]) {
  const spec = verges[rover.world.event];
  if (!spec || !scene.textures.exists('surface-verge')) return;
  const plants = plantVerge(rover, sites);
  const air = Phaser.Display.Color.IntegerToColor(spec.tint);
  // A dozen of each cover the widest view.
  const pool = Array.from({ length: 14 }, () => ({
    body: scene.add.image(0, 0, 'surface-verge', 0).setVisible(false),
    lamp: scene.add.image(0, 0, 'surface-verge', 5).setBlendMode(Phaser.BlendModes.ADD).setVisible(false),
    halo: scene.add
      .image(0, 0, PARTICLE_ATLAS, PARTICLE.glow)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(spec.glow)
      .setVisible(false),
  }));
  let shown = 0;
  return (left: number, base: number, z: number, light: Light) => {
    const { width: w, height: h } = scene.scale;
    const middle = left + w / 2 / z;
    const reach = w / 2 / z + 130;
    const level = 0.34 + 0.6 * Math.max(light.day * (0.75 + 0.25 * light.shade), light.flash * 0.7);
    const warm = light.dusk * 0.14;
    const tint = (dim: number) =>
      Phaser.Display.Color.GetColor(
        air.red * level * dim,
        air.green * level * dim * (1 - warm),
        air.blue * level * dim * (1 - warm * 2)
      );
    const standing = tint(1),
      buried = tint(0.84);
    let n = 0;
    for (const plant of plants) {
      const away = offsetTo(middle, plant.x);
      if (Math.abs(away) > reach || n === pool.length) continue;
      const x = w / 2 + away * z * plant.closer;
      const y = base - plant.y * z;
      const size = plant.size * z;
      if (y - size > h) continue;
      const { body, lamp, halo } = pool[n++]!;
      const upright = plant.kind < STANDING;
      const near = Math.max(0, 1 - Math.abs(offsetTo(rover.x, plant.x)) / 260);
      // The wind bends it. A machine rushing by bends it further.
      const sway = upright ? spec.sway[plant.kind]! : 0;
      const wind = sway * (Math.sin(light.time * 1.6 + plant.x) + light.storm * 1.6);
      const wake = sway * 3 * near * near * Phaser.Math.Clamp(rover.speed / 160, -1, 1);
      const angle = plant.lean + wind + wake;
      // One depth per layer: every body, then every lamp, then every halo, so each draws in one batch.
      const depth = upright ? 8.9 : 2.4;
      for (const [layer, frame, lift] of [
        [body, plant.kind, 0],
        [lamp, plant.kind + 5, 0.001],
      ] as const)
        layer
          .setVisible(true)
          .setFrame(frame, false, false)
          .setDepth(depth + lift)
          .setOrigin(0.5, upright ? FEET : 0.5)
          .setFlipX(plant.flip)
          .setPosition(x, y)
          .setDisplaySize(size, size)
          .setRotation(angle);
      body.setTint(upright ? standing : buried);
      const wake2 = near * near;
      lamp.setAlpha(Math.min(1, (upright ? 0.55 : 0.3) * (1 - 0.7 * light.day) + 0.5 * wake2));
      halo
        .setVisible(light.detail)
        .setDepth(depth + 0.002)
        .setPosition(x + Math.sin(angle) * size * 0.6, y - (upright ? size * 0.6 : 0))
        .setDisplaySize(size * 1.3, size * 1.1)
        .setAlpha((0.1 + 0.26 * wake2) * (1 - 0.65 * light.day));
    }
    for (let i = n; i < shown; i++) for (const layer of Object.values(pool[i]!)) layer.setVisible(false);
    shown = n;
  };
}
