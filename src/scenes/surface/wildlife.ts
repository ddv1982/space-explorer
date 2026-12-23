import { Clamp } from './math';
import Phaser from 'phaser';
import type { Surface } from '@/config/surfaces';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';
import { Companion } from '@/systems/exploration/companion';
import type { SurveyTools } from '@/systems/exploration/surveyTools';
import type { Rover } from '@/systems/exploration/rover';
import { offsetTo } from '@/systems/exploration/survey';
import type { Light } from './light';
import { iceLife } from './expeditions/leviathan';

export function speciesUrl(world: Surface) {
  return '/assets/wildlife/' + world.event + '.webp?w=' + world.speciesFrame.frameWidth;
}

// A missing optional sheet must never block a landing or hide a survey target.
export function creature(scene: Phaser.Scene, depth: number) {
  return (
    scene.textures.exists('surface-species')
      ? scene.add.image(0, 0, 'surface-species', 0).setDepth(depth)
      : scene.add.image(0, 0, PARTICLE_ATLAS, PARTICLE.spark).setDepth(depth)
  ).setVisible(false);
}

export function animateWing(actor: Phaser.GameObjects.Image, cycles: number) {
  const frame = Math.floor(cycles * 12) % 12;
  if (actor.texture.key === 'surface-species' && Number(actor.frame.name) !== frame) actor.setFrame(frame);
}

export function wildlifeView(scene: Phaser.Scene, tools: SurveyTools) {
  const { journey } = tools;
  const { rover } = journey;
  const { world } = rover;
  const { event } = world;
  const { beat, encounter } = journey.plan;
  const aquatic = world.vehicle === 'Skimming';
  const ice = event === 'leviathan';
  const shoal = ice && iceLife(rover);
  const wings = event === 'migration';
  const large = ice || wings;
  const nocturnal = encounter === 'nocturnal';
  const chase = encounter === 'playful';
  // The lead flies in front of the parked lander, behind the active vehicle.
  const creatures = Array.from({ length: 6 }, (_, i) => ({
    actor: creature(scene, i ? 0.2 : 6.6),
    motion: new Companion(rover, beat * (1 + i * 0.047), i),
  }));
  let visible = false,
    joined = false;
  let startled = 0,
    previous = 0,
    farewell = 0,
    outbound = 1,
    launch = 0,
    leadAlpha = 0;
  return (
    left: number,
    base: number,
    z: number,
    light: Light,
    branch: number,
    studied: boolean,
    leaving: boolean,
    reveal = 14
  ) => {
    const { time, storm, day, school } = light;
    school[2] = 0;
    const { x, speed } = rover;
    const dt = Math.min(0.1, time - previous);
    previous = time;
    const nursery = event === 'nursery';
    // Let the garden finish turning toward the beam after a reversal.
    if (nursery) light.ice[3] += (rover.direction - light.ice[3]) * (time ? 1 - Math.exp(-dt * 6) : 1);
    const slip = rover.wonder.response;
    const caught = Math.min(1, journey.reply / 0.72);
    const tern = event === 'gravity';
    const swallow = event === 'shoal' && branch > 0;
    const escort = swallow || (branch > 0 && (large || tern || nursery));
    const distance = offsetTo(x, journey.habitat);
    const alarm =
      !studied && encounter !== 'playful' && Math.abs(speed) > rover.cruiseSpeed && Math.abs(distance) < 270;
    startled += ((alarm ? 1 : 0) - startled) * Math.min(1, dt * 2);
    // A route can cross the pad. Only say goodbye there if no guide is leading.
    const finishing = farewell > 0 && (leaving || farewell < 3);
    // Let an existing pass fade out before a new sweep reuses the lead.
    const guide = leaving || finishing ? 0 : tools.companion;
    if (shoal) shoal(time, light.ice, !!guide || leaving || reveal < 14 || escort || light.aura.gaze);
    const home = studied && !guide && (journey.canBoard || (leaving && visible) || finishing);
    if (!home) farewell = 0;
    else {
      if (!farewell) {
        outbound = rover.direction;
        const { actor, motion } = creatures[0];
        launch = time && actor.visible ? motion.x : -160 * outbound;
        if (!actor.visible) leadAlpha = 0;
      }
      farewell += dt;
    }
    // Once joined, the flock can accompany the pilot beyond its habitat.
    const near = 1 - Math.min(1, Math.abs(distance) / (joined ? 1350 : 640));
    joined = studied && near > (joined ? 0 : 1 / 3);
    const bond = studied || tools.friendly;
    const active = home ? farewell < 3 : escort || (near > 0 && (studied || tools.awake || tools.sweep > 0));
    if (!active && !guide && !visible) return;
    visible = false;

    const count = home ? 1 : escort && (large || tern || swallow) ? 2 : light.detail ? creatures.length : 3;
    const centre = (x - left) * z;
    const span = Math.min(scene.scale.height, scene.scale.width);
    const tint = day < 0.18 ? 0x9dbcec : light.dusk > 0.5 ? 0xffd0ab : 0xffffff;
    const belly = Phaser.Display.Color.GetColor(172 - 64 * day, 197 - 58 * day, 231 - 52 * day);
    for (let i = 0; i < creatures.length; i++) {
      const { actor, motion } = creatures[i];
      const lead = i === 0;
      const guiding = lead ? guide : 0;
      const fresh = !actor.visible || !time;
      // Away from the habitat, let a dismissed guide glide out of view.
      const fading = lead && studied && !home && !active && !guiding && !fresh && leadAlpha > 0;
      if (!guiding && !fading && (!active || i >= count)) {
        actor.setVisible(false);
        continue;
      }
      const p = time * (chase ? 1.5 : lead ? 0.68 : 1.04) + i * 2.83;
      const lane = Math.ceil(i / 2) * (i % 2 ? 1 : -1);
      let spacing = 120 * z;
      let size =
        guiding || fading
          ? 92 * z
          : escort && large && lead
            ? Math.min(world.speciesFrame.frameWidth, span * (ice ? 0.46 : 0.23))
            : escort && ice
              ? Math.min(world.speciesFrame.frameWidth, span * (light.returning ? 0.28 : 0.19))
              : z *
                (swallow ? 62 - i * 18 : lead ? 112 : escort && nursery ? (i === 1 ? 64 : 105 - i * 5) : 68 - i * 5);
      const response =
        encounter === 'musical' ? tools.sweep * 42 : encounter === 'protective' && !bond ? i * 14 : bond ? -22 : 0;
      const altitude =
        120 + response + (1 - day) * 32 + i * 21 + Math.cos(p * 1.6) * 21 + startled * (90 + i * 15) - storm * 45;
      let offset: number, facing: number;
      let height = altitude;
      let alpha = fading ? Math.max(0, leadAlpha - dt * 3) : escort ? branch : Math.min(1, near * 3);
      let angle = 8 * Math.cos(p * 1.3) - startled * 14;
      if (studied || escort) {
        motion.step(dt, guiding || (swallow && lead ? rover.direction : 0), altitude, p, fresh, escort || home);
        if (!motion.opacity && !home) {
          actor.setVisible(false);
          continue;
        }
        alpha *= motion.opacity;
        offset = motion.x;
        height = motion.y;
        facing = motion.facing;
        angle = facing * (angle - Math.min(18, motion.lift * 0.2)) - 15 * (facing - motion.bank);
        if (home) {
          facing = outbound;
          angle = -12 * outbound;
          offset = launch + outbound * farewell * 141;
          height += farewell * 45;
          alpha = Math.min(1, 3 - farewell, time ? leadAlpha + farewell * 4 : 1);
        } else if (lead) leadAlpha = guiding ? 1 : alpha;
      } else {
        // The small ones trace their parent's turn a little late. Swifts
        // chase in pairs, owls make long hunting passes below the flock.
        const orbit = time * (chase ? 1.44 : 0.59 + beat * 0.19) - i * (chase ? 0.5 : 0.89);
        const shelter = Math.min(1, storm * 1.7);
        const reach = (nocturnal ? 138 : chase ? 96 : lead ? 72 : 39) * (1 - 0.65 * shelter);
        offset = distance * (bond ? 0.26 : 0.79) + Math.sin(orbit) * reach;
        spacing *= 1 - 0.43 * shelter;
        facing = Math.sign(Math.cos(orbit));
        height += motion.glide(dt, fresh) - (nocturnal ? 66 : 31) * Math.cos(orbit * 2) - shelter * i * 15;
        height = motion.above(height, dt, fresh);
        angle = facing * (angle - 12 * Math.sin(orbit * 2));
        // A first encounter can turn into an escort without changing sprites.
        motion.lift = 0;
        motion.x = offset;
        motion.y = height;
        motion.cycles = time * motion.beat + i * 0.27;
      }
      // Every bird on the shore turns to look before the pilot knows why. A guide keeps its heading.
      if (light.aura.gaze && !guiding && !home)
        facing = Math.sign(light.aura.x * scene.scale.width - centre - offset * z) || facing;
      actor.setVisible(true);
      visible = true;
      animateWing(actor, motion.cycles);
      if (escort && !guiding && !home) {
        // Bank is continuous through a reversal. Keep the young ahead
        // on either approach without mirroring the shoal in one frame.
        const side = motion.bank * branch;
        if (ice) {
          spacing = side * span * (0.35 - (light.returning ? 0.07 : 0.19) * (1 - caught));
          offset += side * slip * (lead ? 132 : 80);
        }
        if (nursery) {
          spacing = side * z * (i === 1 ? 65 + 166 * slip : 80 - 50 * slip);
          if (light.returning && i > 1) {
            size *= 0.58;
            spacing *= 1 + 0.24 * Math.sin(time + i);
          }
          offset += side * slip * 48;
          if (i !== 1) alpha *= 1 - 0.41 * slip;
        }
        if (wings) {
          const { fall } = journey;
          spacing = side * span * (0.22 + 0.1 * slip + fall);
          alpha *= (1 - fall) * (0.58 + 0.42 * slip);
          offset += side * (lead ? 142 + 620 * fall : 60);
          height += branch * (slip * lane * 39 - (lead ? 58 : 0) + fall * 84);
          angle += facing * (rover.tilt * 54 - slip * branch * (lead ? 13 : 7));
        }
      }
      const sx = centre + offset * z + lane * spacing;
      actor
        .setX(guiding ? Clamp(sx, size / 2, scene.scale.width - size / 2) : sx)
        .setAngle(angle)
        .setFlipX(facing < 0)
        .setDisplaySize(size, size * 0.625)
        .setAlpha(guiding ? 0.92 * motion.opacity : alpha * (ice && escort ? 0.78 : lead ? 0.97 : 0.78 - i * 0.075));
      if (aquatic) {
        const dive = 0.18 + 0.14 * i + 0.075 * Math.sin(p) + startled * 0.45 + (escort || guiding ? 0 : storm * 0.54);
        submerge(actor, light, dive - motion.lift * 0.004 + farewell * 0.2, rover, left, base, z);
        if (escort) {
          if (nursery) {
            actor.y = Math.max(
              actor.y + branch * slip * lane * 9 * z,
              base - rover.surface(left + actor.x / z) * z + actor.displayHeight * 0.48
            );
            actor.setTint(0xa6fff6, 0xc0fff1, 0x4dc7b6, 0x4ca0aa);
          }
          if (i === 1 && !home) {
            school[0] = sx;
            school[1] = actor.y;
            school[2] = branch * (ice ? (time ? caught * Clamp(2 - journey.reply, 0, 1) : Number(!!caught)) : slip);
            actor.setAlpha(actor.alpha + school[2] * (1 - actor.alpha) * 0.68);
          }
        }
        continue;
      }
      if (wings && escort) {
        // The calf banks up the far wall before the pilot reaches the climb.
        height = Math.max(height, rover.surface(left + actor.x / z) + (size * 0.38) / z);
        actor.angle -= Clamp(light.rig[3], 0, 1) * motion.bank * (lead ? 8 : 17);
      }
      actor.y = base - height * z;
      if (tern && branch)
        actor.y += branch * (scene.scale.height * (0.5 + 0.05 * Math.sin(p) + 0.055 * lane) - actor.y);
      if (guiding) actor.setTint(0xffffff);
      else actor.setTint(tint, tint, belly, belly);
    }
  };
}

// Keep aquatic silhouettes below both the hull shadow and its reflection.
export const underwater = 2.85;

// Project the water through the same changing crop as the painted horizon.
// The near school swims behind the ship, with fins clear of the skyline.
export function submerge(
  actor: Phaser.GameObjects.Image,
  light: Light,
  depth: number,
  rover?: Rover,
  left = 0,
  base = 0,
  z = 1
) {
  const h = actor.scene.scale.height;
  const surface = Math.max(0.61, 0.5 + 0.1 / light.view[1]);
  const dive = Clamp(depth, 0, 1);
  const top = h * surface;
  const half = Math.min(actor.displayHeight * 0.48, h * 0.13);
  actor.y = top + half + Math.max(0, h * 0.93 - top - 2 * half) * dive;
  if (rover) {
    const waterline = base - rover.surface(left + actor.x / z) * z;
    actor.y = Math.max(actor.y, waterline + actor.displayHeight * 0.38);
  }
  if (actor.depth !== underwater) actor.setDepth(underwater);
  actor
    .setTint(0x9deaff, 0x9deaff, 0x356fac, 0x356fac)
    .setAlpha(actor.alpha * (0.55 + 0.33 * light.day) * (1 - 0.53 * dive));
}
