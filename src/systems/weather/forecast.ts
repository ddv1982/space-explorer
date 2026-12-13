import type { WeatherProfile } from '@/config/flightPaths';
import { createSeededRandom } from '@/utils/seededRandom';

/** Tangent-plane coordinates in planet radii. Clock advances only with visible, unpaused flight. */
export function forecast(profile: WeatherProfile, seed: number, level: number, rings = false, ionized = false) {
  const random = createSeededRandom(`weather-${seed}-${level}`);
  const { field } = profile;
  const vortex = field === 'cyclone' || field === 'vortex';
  const emission = field === 'curtain' || field === 'current' || field === 'solar' || field === 'ice';
  const electric = ionized || field === 'cyclone' || field === 'bands';
  const phase = random() * Math.PI * 2;
  const latitude = (rings ? -0.31 : 0.5) + (random() - 0.5) * 0.24;
  const radius = field === 'solar' ? 0.98 : 0.7;
  const speed = profile.speed * (0.84 + 0.32 * random());
  const strength = ionized ? 0.98 : 0.68 + random() * 0.29;
  // The projected minor axis shrinks toward the limb. Keep the opaque footprint on the disc.
  const span = vortex ? 0.38 : field === 'solar' ? 0.29 : 0.56;
  const aspect = vortex ? 0.68 : field === 'solar' ? 0.74 : 0.46;
  let time = 0;
  return {
    span,
    aspect,
    emission,
    strength,
    angle: latitude,
    turn: 0,
    glow: 0,
    echo: 0,
    drift: 0,
    radius,
    advance(deltaMs: number) {
      time += deltaMs * 0.001 * speed;
      const t = time + phase;
      this.angle = latitude + 0.035 * Math.sin(t * 0.16);
      this.turn = vortex ? phase + time * 0.062 : 0;
      this.drift = vortex ? 0 : 0.035 * Math.sin(t * 0.48);
      this.echo = electric ? Math.max(0, Math.sin(t * 0.94)) ** 38 * (0.7 + 0.3 * Math.cos(t * 12)) : 0;
      this.glow = electric ? 0.05 + this.echo * 0.94 : 0.36 + 0.2 * Math.sin(t * 0.9) + 0.11 * Math.sin(t * 1.41);
    },
  };
}
