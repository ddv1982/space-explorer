import type Phaser from 'phaser';
import type { Surface } from '@/config/surfaces';
import { withCanvasTexture } from '@/utils/generatedTexture';
import { trails } from '@/config/trails';
import type { SurveyTools } from '@/systems/exploration/surveyTools';
import { offsetTo } from '@/systems/exploration/survey';
import type { Light } from './light';

// A single illuminated profile serves both the field guide and the flock.
// Wingtip, trailing edge and tail length distinguish the local species.
export function paintSpecies(ctx: CanvasRenderingContext2D, world: Surface) {
  const [x, y, tail] = trails[world.event].wings;
  const tint = '#' + world.colour.toString(16).padStart(6, '0');
  const ocean = world.event === 'migration' || world.event === 'garden' || world.event === 'leviathan';
  ctx.lineJoin = 'round';
  function plate(d: string, top: number, bottom: number) {
    const gradient = ctx.createLinearGradient(0, top, 0, bottom);
    gradient.addColorStop(0, '#fffada');
    gradient.addColorStop(0.24, tint);
    gradient.addColorStop(0.58, '#275278');
    gradient.addColorStop(1, '#08132f');
    const path = new Path2D(d);
    ctx.fillStyle = gradient;
    ctx.fill(path);
    ctx.strokeStyle = tint;
    ctx.lineWidth = 1.6;
    ctx.stroke(path);
  }
  const belly = ocean ? 118 : 87;
  plate(`M215 66 Q244 16 269 ${y + 15} Q236 58 239 70Z`, y, 70);
  plate(
    `M296 72 Q271 51 228 57 Q161 70 87 69 Q53 64 12 41 Q30 61 47 71 L9 92 Q52 80 101 78 Q${tail} 72 201 ${belly} Q262 ${belly} 296 72Z`,
    54,
    belly
  );
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(0, 72);
    ctx.scale(1, side);
    ctx.translate(0, -72);
    plate(
      `M230 68 Q190 19 ${x} ${y} Q${x + 24} 36 ${tail} 38 L${tail + 22} 43 L${tail - 21} 53 Q143 56 160 71 Q197 83 230 68Z`,
      y,
      76
    );
    ctx.lineWidth = 1;
    for (let i = 0; i < 6; i++) {
      ctx.strokeStyle = i === 0 ? '#fff' : tint + 'a0';
      ctx.beginPath();
      ctx.moveTo(217 - i * 7, 67);
      ctx.quadraticCurveTo(174 - i * 4, 32 + i * 5, x + 20 + i * 3, y + 8 + i * 7);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.fillStyle = '#feffce';
  ctx.shadowColor = tint;
  ctx.shadowBlur = 6;
  for (let i = 0; i < 8; i++) {
    ctx.beginPath();
    ctx.arc(271 - i * 9, 70 + Math.sin(i * 0.72) * 4, i ? 1.5 : 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function wildlifeView(scene: Phaser.Scene, tools: SurveyTools) {
  const { journey } = tools;
  const { rover } = journey;
  const texture = withCanvasTexture(scene, 'surface-species', 320, 144, (ctx) => paintSpecies(ctx, rover.world));
  const sprite = (depth: number) => scene.add.image(0, 0, texture).setDepth(depth).setVisible(false);
  const creatures = Array.from({ length: 6 }, (_, i) => sprite(i ? 0.2 : 4.5));
  const reflection = rover.world.vehicle === 'Skimming' ? sprite(3).setFlipY(true).setTint(0xa2c8ff) : undefined;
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
    const near = farewell ? 1 : 1 - Math.min(1, Math.abs(distance) / 640);
    const bond = studied || tools.friendly;
    const guide = !journey.onTrail && !light.inside && tools.companion;
    const active = (escort || (near > 0 && (studied || tools.awake || tools.sweep > 0))) && !light.inside;
    if (!active && !guide && !visible) return;
    visible = active || !!guide;
    reflection?.setVisible(false);
    const centre = (x - left) * z;
    const span = Math.min(scene.scale.height, scene.scale.width);
    for (let i = 0; i < creatures.length; i++) {
      const actor = creatures[i],
        lead = i === 0;

      if (lead && guide) {
        const ahead = Math.min(scene.scale.width * 0.31, (142 + Math.sin(time * 1.6) * 17) * z);
        actor
          .setVisible(true)
          .setPosition(centre + guide * ahead, base - (rover.y + 98 + Math.sin(time * 2.7) * 11) * z)
          .setDisplaySize(78 * z, (28 + 6 * Math.sin(time * 6)) * z)
          .setFlipX(guide < 0)
          .setAngle(guide * 7 * Math.cos(time * 2.7))
          .setAlpha(0.92);
        continue;
      }
      actor.setVisible(active && (i < 3 || light.detail));
      if (!actor.visible) continue;
      const p = time * (journey.plan.encounter === 'playful' ? 1.5 : lead ? 0.68 : 1.04) + i * 2.83;
      const fly = farewell
        ? -88 + 92 * Math.sin(p * 0.43)
        : escort
          ? ice
            ? Math.min(115, Math.abs(speed) * 0.48) * rover.direction
            : 0
          : distance * (bond ? 0.26 : 0.79);
      const turn = Math.cos(p);
      const response =
        journey.plan.encounter === 'musical'
          ? tools.sweep * 42
          : journey.plan.encounter === 'protective' && !bond
            ? i * 14
            : bond
              ? -22
              : 0;
      const sx = centre + (fly + Math.sin(p) * (lead ? 95 : 52) + (i % 2 ? 1 : -1) * i * 42 - speed * 0.12 * i) * z;
      let sy =
        escort && ice
          ? base + span * 0.12
          : base -
            z *
              (120 +
                response +
                (1 - day) * 32 +
                i * 21 +
                Math.cos(p * 1.6) * 26 +
                startled * (90 + i * 15) -
                storm * 45);
      const size = escort && (ice || migration) && lead ? span * (ice ? 0.76 : 0.55) : z * (lead ? 112 : 64 - i * 5);
      if (escort && migration) sy = Math.min(sy, base - (rover.y + 52) * z - size * 0.29);
      actor
        .setPosition(sx, sy)
        .setAngle(8 * Math.cos(p * 1.3) - startled * 14)
        .setFlipX(escort ? rover.direction < 0 : turn < 0)
        .setDisplaySize(size * (escort ? 1 : 0.28 + 0.72 * Math.abs(turn)), size * (0.4 + 0.06 * Math.sin(p * 4)))
        .setAlpha((escort ? branch : Math.min(1, near * 3)) * (ice && escort ? 0.48 : lead ? 1 : 0.72));
      if (lead && reflection && light.detail && !escort) {
        reflection
          .setVisible(true)
          .setPosition(sx, base + (base - sy) * 0.41)
          .setAngle(-actor.angle)
          .setFlipX(actor.flipX)
          .setDisplaySize(actor.displayWidth, actor.displayHeight * 0.48)
          .setAlpha(actor.alpha * 0.24);
      }
    }
  };
}
