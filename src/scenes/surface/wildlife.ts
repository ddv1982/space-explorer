import Phaser from 'phaser';
import type { Surface } from '@/config/surfaces';
import { filmImage } from '@/systems/flight/filmSprites';
import { trails } from '@/config/trails';
import type { SurveyTools } from '@/systems/exploration/surveyTools';
import { offsetTo } from '@/systems/exploration/survey';
import type { Light } from './light';

export function speciesUrl(world: Surface) {
  return '/assets/wildlife/' + world.event + '.webp';
}

// A missing optional sheet must never block a landing or hide a survey target.
export function creature(scene: Phaser.Scene, depth: number) {
  return (
    scene.textures.exists('surface-species')
      ? scene.add.image(0, 0, 'surface-species', 0).setDepth(depth)
      : filmImage(scene, 3, depth)
  ).setVisible(false);
}

export function animateWing(actor: Phaser.GameObjects.Image, cycles: number) {
  const frame = Math.floor(cycles * 12) % 12;
  if (actor.texture.key === 'surface-species' && Number(actor.frame.name) !== frame) actor.setFrame(frame);
}

export function wildlifeView(scene: Phaser.Scene, tools: SurveyTools) {
  const { journey } = tools;
  const { rover } = journey;
  const creatures = Array.from({ length: 6 }, (_, i) => creature(scene, i ? 0.2 : 4.5));
  const aquatic = rover.world.vehicle === 'Skimming';
  const rate = trails[rover.world.event].beat;
  let visible = false;
  let startled = 0,
    previous = 0;
  return (left: number, base: number, z: number, light: Light, branch: number, studied: boolean) => {
    const { time, storm, day } = light;
    const { x, speed, world } = rover;
    const migration = world.event === 'migration',
      ice = world.event === 'leviathan';
    const escort = branch > 0 && (ice || migration || world.event === 'nursery');
    const distance = offsetTo(x, journey.habitat);
    const dt = time - previous;
    previous = time;
    const alarm =
      journey.plan.encounter !== 'playful' && Math.abs(speed) > rover.cruiseSpeed && Math.abs(distance) < 270;
    startled += ((alarm ? 1 : 0) - startled) * Math.min(1, dt * 2);
    const farewell = studied && journey.canBoard && !journey.onTrail;
    const following = studied && !journey.onTrail && !farewell && Math.abs(speed) > 20;
    const near = farewell ? 1 : 1 - Math.min(1, Math.abs(distance) / (following ? 1350 : 640));
    const bond = studied || tools.friendly;
    const guide = !journey.onTrail && !light.inside && tools.companion;
    const active = (escort || (near > 0 && (studied || tools.awake || tools.sweep > 0))) && !light.inside;
    if (!active && !guide && !visible) return;
    visible = active || !!guide;

    const centre = (x - left) * z;
    const span = Math.min(scene.scale.height, scene.scale.width);
    const tint = day < 0.18 ? 0x9dbcec : light.dusk > 0.5 ? 0xffd0ab : 0xffffff;
    const belly = Phaser.Display.Color.GetColor(172 - 64 * day, 197 - 58 * day, 231 - 52 * day);
    for (let i = 0; i < creatures.length; i++) {
      const actor = creatures[i],
        lead = i === 0;

      const beat = time * rate * (1 + i * 0.047) + i * 0.27;
      if (lead && guide) {
        animateWing(actor, beat);
        const ahead = Math.min(scene.scale.width * 0.31, (142 + Math.sin(time * 1.6) * 17) * z);
        actor
          .setVisible(true)
          .setPosition(centre + guide * ahead, base - (rover.y + 98 + Math.sin(time * 2.7) * 11) * z)
          .setDisplaySize(92 * z, 57.5 * z)
          .setTint(0xffffff)
          .setFlipX(guide < 0)
          .setAngle(guide * 7 * Math.cos(time * 2.7))
          .setAlpha(0.92);
        if (aquatic) submerge(actor, light, 0.12);
        continue;
      }
      actor.setVisible(active && (escort && ice ? i < 2 : i < 3 || light.detail));
      if (!actor.visible) continue;
      animateWing(actor, beat);
      const p = time * (journey.plan.encounter === 'playful' ? 1.5 : lead ? 0.68 : 1.04) + i * 2.83;
      const fly = farewell
        ? -88 + 92 * Math.sin(p * 0.43)
        : escort
          ? ice
            ? Math.min(115, Math.abs(speed) * 0.48) * rover.direction
            : 0
          : following
            ? -rover.direction * (66 + 32 * Math.sin(p * 0.7))
            : distance * (bond ? 0.26 : 0.79);
      const turn = Math.cos(p);
      // Stagger lanes in pairs. A narrow turn never compresses the whole sprite.
      const lane = Math.ceil(i / 2) * (i % 2 ? 1 : -1);
      const spacing = escort && (migration || ice) ? span * (ice ? 0.35 : 0.29) : 120 * z;
      const sx = centre + (fly + Math.sin(p) * (lead ? 42 : 19)) * z + lane * spacing;
      const size =
        escort && (ice || migration) && lead
          ? span * (ice ? 0.46 : 0.5)
          : escort && ice
            ? span * 0.19
            : z * (lead ? 112 : 68 - i * 5);
      const width = size * (escort ? 1 : 0.8 + 0.2 * Math.abs(turn));
      actor
        .setX(sx)
        .setAngle(8 * Math.cos(p * 1.3) - startled * 14)
        .setFlipX(escort || following ? rover.direction < 0 : turn < 0)
        .setDisplaySize(width, size * 0.625)
        .setAlpha((escort ? branch : Math.min(1, near * 3)) * (ice && escort ? 0.48 : lead ? 0.97 : 0.78 - i * 0.075));
      if (aquatic) {
        submerge(actor, light, 0.18 + 0.14 * i + 0.075 * Math.sin(p) + startled * 0.45);
        continue;
      }
      const response =
        journey.plan.encounter === 'musical'
          ? tools.sweep * 42
          : journey.plan.encounter === 'protective' && !bond
            ? i * 14
            : bond
              ? -22
              : 0;
      const altitude =
        120 + response + (1 - day) * 32 + i * 21 + Math.cos(p * 1.6) * 26 + startled * (90 + i * 15) - storm * 45;
      actor.y = Math.min(base - z * altitude, base - (rover.y + 56) * z - size * 0.32);
      actor.setTint(tint, tint, belly, belly);
    }
  };
}

// Project the water through the same changing crop as the painted horizon.
// The near school swims behind the ship, with fins clear of the skyline.
export function submerge(actor: Phaser.GameObjects.Image, light: Light, depth: number) {
  const h = actor.scene.scale.height;
  const surface = Math.max(0.61, 0.5 + 0.1 / light.view[1]);
  const dive = Math.max(0, Math.min(1, depth));
  const top = h * surface;
  const half = Math.min(actor.displayHeight * 0.48, h * 0.13);
  actor.y = top + half + Math.max(0, h * 0.93 - top - 2 * half) * dive;
  if (actor.depth !== 3.1) actor.setDepth(3.1);
  actor
    .setTint(0x9deaff, 0x9deaff, 0x356fac, 0x356fac)
    .setAlpha(actor.alpha * (0.55 + 0.33 * light.day) * (1 - 0.53 * dive));
}
