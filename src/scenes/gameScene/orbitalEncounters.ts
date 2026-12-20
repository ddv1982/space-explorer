import { fleetCatalog } from '@/config/fleetCatalog';
import { flightInset } from '@/utils/flightFrame';
import Phaser from 'phaser';
import type { Encounter, FlightPath } from '@/config/flightPaths';
import { PARTICLE } from '@/systems/effects/particleTextureFactory';
import { ease, projectedSize, type projectPassage } from '@/systems/flight/passage';
import { createSeededRandom } from '@/utils/seededRandom';
import { createPlanet, glint, expose } from '../shared/orbit';

type Orbit = ReturnType<typeof projectPassage>;
type Pass = (orbit: Orbit, t: number, alpha: number) => void;

// Reconstruct every pose from distance. Pause, Still, resizes and retries need no clocks or tweens.
export function createEncounters(
  scene: Phaser.Scene,
  path: FlightPath,
  seed: number,
  left: boolean,
  lightOnly: boolean
) {
  const random = createSeededRandom(`sky-${seed}-${path.name}`);
  const glow = (frame: string, tint: number) => glint(scene, -16, tint, frame);

  function createPass(kind: Encounter, late: boolean): Pass {
    const tilt = random() * 0.32 - 0.16;
    // The tidal star is seen in the existing lens, and wrecks cast a
    // shadow through the dust. Neither needs another silhouette.
    if (kind === 'tidal-star' || kind === 'wreckage')
      return (_pose, _t, alpha) => {
        weather[kind] = alpha;
      };
    if (lightOnly)
      return (_pose, _t, alpha) => {
        weather.transmission *= 1 - alpha * 0.38;
      };
    if (kind === 'moonrise') {
      const moon = createPlanet(scene, 6, -19, left);
      const direction = path.track === 'rings' || path.track === 'deep' ? 1 : -1;
      return ({ x, y, side, diameter: d, span }, t, alpha) => {
        const rise = ease(t);
        moon?.(
          x - side * d * (0.27 + 0.24 * rise),
          y + direction * d * (0.12 + 0.22 * rise),
          span * (0.14 + 0.14 * rise),
          0xaebedb,
          alpha
        );
      };
    }
    if (kind === 'meteor') {
      const trails = Array.from({ length: 6 }, (_, i) => ({
        streak: glow(PARTICLE.flare, i ? 0xffc583 : 0xffefe1),
        spread: (random() - 0.5) * 0.19,
        lag: random() * 0.15,
      }));
      return ({ span, side }, t, alpha) => {
        const split = ease((t - 0.44) * 4);
        for (const [i, { streak, spread, lag }] of trails.entries()) {
          const size = span * (i ? 0.12 : 0.36);
          const x = span * (0.32 - 0.24 * t + spread * split);
          streak
            .setPosition(
              (side > 0 ? scene.scale.width : 0) - flightInset(scene.scale) - side * x,
              scene.scale.height * (0.19 + 0.53 * t - lag * split)
            )
            .setDisplaySize(size, size * 0.076)
            .setRotation(side * (1.09 + spread * split * 2))
            .setAlpha(alpha * (i ? 0.78 * split : 1 - 0.9 * split));
        }
      };
    }
    if (kind === 'diamond') {
      const streak = glow(PARTICLE.flare, 0xfff4db);
      const halo = glow(PARTICLE.glow, 0xffcb8b);
      return ({ x, y, side, diameter: d, span, sunX, sunY }, t, alpha) => {
        const sx = x - side * d * sunX,
          sy = y - d * sunY;
        const size = Math.min(d, span) * (0.43 + 0.48 * Math.sin(t * Math.PI) ** 2);
        expose(streak, sx, sy, size, size * 0.18, 0.68 * alpha);
        expose(halo, sx, sy, size * 0.38, size * 0.38, 0.42 * alpha);
      };
    }
    if (kind === 'storm')
      return (_pose, _t, alpha) => {
        weather.storm = alpha;
      };
    if (kind === 'eruption') {
      if (!scene.textures.exists(kind)) return () => {};
      const image = scene.add.image(0, 0, kind).setDepth(-18.72).setBlendMode(Phaser.BlendModes.ADD);
      image.setOrigin(0.5, 0.76);
      return ({ x, y, diameter: d, side, span }, t, alpha) => {
        const angle = 0.63 + tilt;
        const size = Math.min(768, d * 0.75, span * 0.69);
        image
          .setPosition(x - side * d * 0.487 * Math.cos(angle), y - d * 0.487 * Math.sin(angle))
          .setRotation(-side * (Math.PI / 2 - angle))
          .setDisplaySize(size, size * (0.28 + t * 0.54))
          .setAlpha(alpha);
      };
    }

    const ice = kind === 'glacier';
    const distant = kind === 'ark' || kind === 'convoy';
    const [frame, count, extent] = fleetCatalog.orbit.traffic[kind];
    const pieces = Array.from({ length: count }, (_, i) => {
      const body = ice
        ? glow(PARTICLE.smoke, 0x9addee)
        : scene.add
            .image(0, 0, 'transit', String(frame))
            .setDepth(-14.5)
            .setTint(distant ? 0x8795ac : 0xb9c6db);
      return {
        body,
        bearing: i ? random() * 0.23 : 0.12,
        offset: i ? (i % 2 ? 1 : -1) * (0.1 + 0.085 * i) : 0,
        angle: kind === 'convoy' || count === 1 ? tilt : random() * 6.28,
        scale: i ? 0.25 + random() * 0.44 : 1,
      };
    });
    const cable =
      kind === 'terminal' ? scene.add.image(0, 0, '__WHITE').setTint(0xffcc88).setDepth(-14.6).setOrigin(0.5, 0) : null;
    return (pose, t, alpha) => {
      const { side, span } = pose;
      const { width: w, height: h } = scene.scale;
      const edge = late ? -side : side;
      const depth = projectedSize(0.48, 1.42, t);
      for (const { body, bearing, offset, angle, scale } of pieces) {
        const width = Math.min(ice ? 280 : body.frame.cutWidth, span * extent * depth * scale);
        const x = (edge > 0 ? w : 0) - flightInset(scene.scale) - edge * span * (bearing + 0.065 - 0.12 * t);
        const y = h * (0.16 + 0.74 * t + offset);
        if (ice) {
          // Edge-on, on either side of a clear interval at cyclone latitude.
          const cellY = pose.y - 0.16 * pose.diameter;
          expose(
            body,
            x,
            cellY + (offset < 0 ? -1 : 1) * span * (0.17 + Math.abs(offset) * 0.24),
            width,
            width * 0.18,
            alpha * 0.57
          )?.setRotation(tilt - edge * 0.3);
        } else
          expose(body, x, y, width, (width * body.height) / body.width, alpha * (distant ? 0.57 : 0.81))
            ?.setFlipX(edge > 0)
            .setRotation(angle + edge * (t - 0.5) * 0.35);
        expose(cable, x, y, 1.4, h, alpha * 0.59)?.setRotation(edge * 0.21);
      }
    };
  }

  const weather = { storm: 0, boost: 0, wreckage: 0, 'tidal-star': 0, transmission: 1 };
  const passes = path.encounters.map((kind, index) => {
    const draw = createPass(kind, index === 1);
    const duration = kind === 'meteor' ? 0.12 : 0.64;
    const start = index * 0.3 + (0.64 - duration) / 2 + random() * 0.06;
    return { draw, start, kind, duration };
  });
  return (pose: Orbit, p: number) => {
    let boost = 0;
    weather.transmission = 1;
    for (const { draw, start, kind, duration } of passes) {
      const t = Math.max(0, Math.min(1, (p - start) / duration));
      const alpha = ease(t * 4.6) * ease((1 - t) * 4.6);
      draw(pose, t, alpha);
      if (kind === 'diamond' || kind === 'eruption') boost += 0.23 * alpha;
    }
    weather.boost = boost;
    return weather;
  };
}
