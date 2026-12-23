import Phaser from 'phaser';
import { VERGE_FEET, VERGE_VARIANTS, verges } from '@/config/verges';
import { air } from '@/config/surfaceLighting';
import { trails } from '@/config/trails';
import { circumference, landings, offsetTo, westEdge } from '@/systems/exploration/survey';
import type { Rover } from '@/systems/exploration/rover';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';
import { mixColor, shaded, tinted } from '@/utils/colorUtils';
import { createSeededRandom } from '@/utils/seededRandom';
import type { Light } from './light';
import { lensHalf } from './terrainMesh';

/** Room for one group. Open ground between groups keeps the road calm. */
const STEP = 430;

export interface Plant {
  x: number;
  /** Distance from the middle of the road, towards the lens. */
  d: number;
  kind: number;
  size: number;
  flip: boolean;
  lean: number;
}

/** The same roadside on every visit. Nothing stands where the pilot has to look: pads, sites and the wonder stay clear. */
export function plantVerge({ world }: Pick<Rover, 'world'>, sites: number[]) {
  const spec = verges[world.event];
  const plants: Plant[] = [];
  if (!spec) return plants;
  const random = createSeededRandom(world.title + ' verge');
  const { span } = trails[world.event];
  const clear = (x: number) =>
    [...sites, ...landings].every((site) => Math.abs(offsetTo(x, site)) >= 190) &&
    (x < span[0] - 60 || x > span[1] + 60);
  const add = (plant: Plant) => {
    if (clear(plant.x)) plants.push(plant);
  };
  for (let slot = 0; slot < Math.floor(circumference / STEP); slot++) {
    const x = westEdge + (slot + 0.3 + random() * 0.4) * STEP;
    // The tallest grows in the middle, with smaller ones thinning out around it.
    const count = 2 + Math.floor(random() * 3);
    for (let i = 0; i < count; i++) {
      const out = i ? (i % 2 ? 1 : -1) * (24 + 17 * i + 12 * random()) : 0;
      add({
        x: x + out,
        d: -(50 + 26 * random()),
        kind: Math.floor(random() * VERGE_VARIANTS),
        size: 104 * (1 - 0.13 * i + 0.24 * random()),
        flip: random() > 0.5,
        lean: (random() - 0.5) * 0.14 + out * 0.0016,
      });
    }
  }
  return plants;
}

/** Stand the plants in the 3D bank itself: the soil covers their feet. */
export function verge(
  scene: Phaser.Scene,
  world: Phaser.GameObjects.World3D,
  rover: Rover,
  sites: number[],
  height: (x: number, d: number) => number,
  attach: (x: number, mesh: Phaser.GameObjects.Mesh3D, top: number) => void
) {
  const spec = verges[rover.world.event];
  if (!spec || !scene.textures.exists('surface-verge')) return;
  const plants = plantVerge(rover, sites).map((plant) => {
    const y = height(plant.x, plant.d) - plant.size * 0.07;
    const body = world
      .addBillboard(plant.x * 0.01, y * 0.01, plant.d * 0.01, 'surface-verge', plant.kind)
      .setSize(plant.size * 0.01)
      .setOrigin(0.5, VERGE_FEET)
      .setFlip(plant.flip)
      // Face the lens squarely, so the lamp drawn over it lands on its own bulb.
      .setUpright(false)
      .setLighting(false)
      .setTransparent(true);
    attach(plant.x, body, (y + plant.size) * 0.01);
    return { ...plant, body };
  });
  // Enough for the widest screen at the highest climb. Plain reeds carry no light.
  const pool = Array.from({ length: spec.glow === undefined ? 0 : 40 }, () => ({
    lamp: scene.add
      .image(0, 0, 'surface-verge', VERGE_VARIANTS)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setOrigin(0.5, VERGE_FEET)
      .setDepth(2.02)
      .setVisible(false),
    halo: scene.add
      .image(0, 0, PARTICLE_ATLAS, PARTICLE.glow)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(spec.glow!)
      .setDepth(2.03)
      .setVisible(false),
  }));
  const moon = tinted(air[rover.world.event][2], 160);
  const point = new Phaser.Math.Vector3();
  let shown = 0;
  return (middle: number, reach: number, scale: number, light: Light) => {
    const level =
      0.3 + 0.64 * Math.max(light.day * (0.75 + 0.25 * light.shade), light.flash * 0.7, light.aura.power * 0.8);
    const warm = light.dusk * 0.14;
    const hue = mixColor(moon, spec.tint, 0.2 + 0.8 * light.day);
    let n = 0;
    for (const plant of plants) {
      const away = Math.abs(offsetTo(middle, plant.x));
      // The far shoulder shows more of itself than the road does.
      if (away > reach * 1.15 + 130) continue;
      const near = Math.max(0, 1 - Math.abs(offsetTo(rover.x, plant.x)) / 260);
      // What passes right behind the machine steps back, so its outline stays clear.
      const behind = 1 - Phaser.Math.SmoothStep(Math.abs(offsetTo(rover.x, plant.x)), 45, 120);
      // The wind bends it. A machine rushing by bends it further.
      const sway = spec.sway;
      const wind = sway * (Math.sin(light.time * 1.6 + plant.x) + light.storm * 1.6);
      const wake = sway * 3 * near * near * Phaser.Math.Clamp(rover.speed / 160, -1, 1);
      const angle = plant.lean + wind + wake;
      // The headlights find what stands just ahead.
      const lit = Math.min(1, level + 0.3 * near * (1 - light.day)) * (1 - 0.45 * behind);
      plant.body
        // Stalks and posts would show between a flying ship and the ground, so there they fade.
        .setAlpha(rover.spec.lift ? 1 - 0.9 * behind : 1)
        .setRotation(-angle)
        .setTint(shaded(hue, lit, lit * (1 - warm), lit * (1 - warm * 2)));
      if (n === pool.length) continue;
      world.camera.project(plant.body.x, plant.body.y, plant.body.z, point);
      const { lamp, halo } = pool[n++]!;
      const x = point.x * scale,
        y = point.y * scale;
      const size = ((plant.size * 0.01 * world.height) / (2 * Math.tan(lensHalf) * point.z)) * scale;
      const dark = (1 - 0.75 * light.day) * (1 + 0.8 * light.aura.power);
      lamp
        .setVisible(true)
        .setFrame(plant.kind + VERGE_VARIANTS, false, false)
        .setFlipX(plant.flip)
        .setPosition(x, y)
        .setDisplaySize(size, size)
        .setRotation(angle)
        .setAlpha(Math.min(1, 0.6 * dark + 0.4 * near * near) * (1 - behind));
      halo
        .setVisible(light.detail)
        .setPosition(x + Math.sin(angle) * size * 0.6, y - size * 0.6)
        .setDisplaySize(size * 1.3, size * 1.1)
        .setAlpha((0.1 + 0.2 * near * near) * dark * (1 - behind));
    }
    for (let i = n; i < shown; i++) for (const layer of Object.values(pool[i]!)) layer.setVisible(false);
    shown = n;
  };
}
