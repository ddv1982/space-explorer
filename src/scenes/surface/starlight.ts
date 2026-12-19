import type Phaser from 'phaser';
import type { Atlas } from '@/config/atlas';
import { getLevelConfig } from '@/config/LevelsConfig';
import { letterPair, nightSky } from '@/systems/exploration/nightSky';
import type { Journey } from '@/systems/exploration/journey';
import { audioManager } from '@/systems/AudioManager';
import { withCanvasFrameStrip } from '@/utils/generatedTexture';
import type { notices } from './notices';

// Both halves share one upload. Only the two opacities change at night.
function stroke(points: [number, number][], colour: string) {
  return (ctx: CanvasRenderingContext2D) => {
    ctx.strokeStyle = colour + '88';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.stroke();
    for (const [i, [x, y]] of points.entries()) {
      const r = i % 3 ? 10 : 21;
      const light = ctx.createRadialGradient(x, y, 0, x, y, r);
      light.addColorStop(0, 'white');
      light.addColorStop(0.13, colour + 'cc');
      light.addColorStop(0.35, colour + '44');
      light.addColorStop(1, colour + '00');
      ctx.fillStyle = light;
      ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
      ctx.fillStyle = '#fff';
      ctx.fillRect(x - r / 2, y - 0.45, r, 0.9);
      ctx.fillRect(x - 0.45, y - r / 3, 0.9, (2 * r) / 3);
    }
  };
}

export function starlight(
  scene: Phaser.Scene,
  level: number,
  atlas: Atlas,
  journey: Journey,
  messages: ReturnType<typeof notices>
) {
  const sky = nightSky(level, atlas, journey);
  const { name, first, last, local, other } = letterPair(level);
  const texture = withCanvasFrameStrip(
    scene,
    'surface-stars',
    320,
    144,
    {
      a: stroke(first[2], '#ffbb62'),
      b: stroke(last[2], '#79dcff'),
    },
    2
  );
  const stars = [first, last].map((voice) =>
    scene.add
      .image(0, 0, texture, voice === first ? 'a' : 'b')
      .setDepth(-2)
      .setBlendMode(1)
      .setVisible(false)
  );
  // The accretion disc fills Omega Spire's lower sky.
  const altitude = journey.rover.world.event === 'gravity' ? 0.145 : 0.25;
  let pending = false;
  let brightness = 0;
  return {
    step(dt: number, hour: number, stopped: boolean) {
      if (sky.step(dt, hour, stopped)) pending = true;
      if (!pending || !messages.quiet || journey.riding) return;
      pending = false;
      const paired = atlas.letters[other[0] - 1];
      messages.note(
        name +
          ' · ' +
          (atlas.letters.every(Boolean)
            ? 'Starlight for Ace hulls'
            : paired
              ? 'Letters joined'
              : 'Paired with ' + getLevelConfig(other[0]).planetName),
        local[1],
        7,
        true
      );
      const chord = journey.rover.world.chord;
      audioManager.playDiscoveryNote(chord[1], 0.24);
      audioManager.playDiscoveryNote(chord[2], 0.21, 0.48);
      if (paired) audioManager.playDiscoveryNote(chord[0] + 12, 0.19, 1.15);
    },
    draw(hour: number, time: number, dt: number) {
      const open = sky.open(hour);
      const target = open ? Math.max(atlas.letters[level - 1] ? 0.42 : 0, (sky.rest - 2) / 4) : 0;
      brightness = !time || !open ? target : brightness + (target - brightness) * (1 - Math.exp(-dt * 3));
      if (!brightness && !stars[0].visible && !stars[1].visible) return;
      const { width: w, height: h } = scene.scale;
      const wide = w >= h;
      const scale = Math.min(w / (wide ? 720 : 400), h / 535, 1.6);
      for (let i = 0; i < 2; i++) {
        const own = (i ? last : first) === local;
        const alpha = own || atlas.letters[other[0] - 1] ? brightness : 0;
        stars[i]
          .setVisible(alpha > 0.01)
          .setPosition(w * (wide ? 0.76 : 0.5), h * (wide ? altitude : 0.425))
          .setScale(scale)
          .setAlpha(alpha);
      }
    },
  };
}
