import { type WeatherProfile } from '@/config/flightPaths';
import { createSeededRandom } from '@/utils/seededRandom';

export function electrical(field: WeatherProfile['field']) {
  return field === 'cyclone' || field === 'bands' || field === 'foundry';
}

const wave = (x: number) => Math.exp(-x * x);

/** Sample an independent weather clock. The cycle includes build, peak and decay.
 * Strike position depends on the interval index, never on how many frames were drawn. */
export function forecast(profile: WeatherProfile, seed: number, level: number, rings = false, ionized = false) {
  const random = createSeededRandom(`weather-${seed}-${level}`);
  const { field } = profile;
  const vortex = field === 'cyclone' || field === 'vortex';
  const emission = ['curtain', 'current', 'solar', 'ice'].includes(field);
  const electric = ionized || electrical(field);
  const phase = random() * Math.PI * 2;
  const latitude = (rings ? -0.31 : 0.5) + (random() - 0.5) * 0.24;
  const speed = profile.speed * (0.84 + 0.32 * random());
  const strength = ionized ? 0.98 : 0.68 + random() * 0.29;
  const span = vortex ? 0.38 : field === 'solar' ? 0.29 : 0.56;
  const radius = field === 'solar' ? 0.98 : 0.7;
  const aspect = vortex ? 0.68 : field === 'solar' ? 0.74 : 0.46;

  return {
    span,
    aspect,
    radius,
    kind: field === 'solar' ? 4 : emission ? 2 : vortex ? 1 : 0,
    elapsed: 0,
    latitude,
    angle: latitude,
    turn: 0,
    glow: 0,
    echo: 0,
    wind: 0,
    activity: 0,
    cellX: 0,
    cellY: 0,
    fork: 0,
    advance(deltaMs: number, storm = 0) {
      this.elapsed += deltaMs;
      const time = this.elapsed * 0.001 * speed;
      const t = time + phase;
      this.wind = time + phase * 18;
      this.angle = latitude + 0.045 * Math.sin(t * 0.16);
      this.turn = vortex ? phase + time * 0.12 : 0;
      const peak = (0.5 - 0.5 * Math.cos(t * 0.21)) ** 2;
      this.activity = strength * (0.65 + 0.35 * peak);
      const count = Math.floor(t / 3.8);
      const hash = Math.sin(phase + count * 47.13) * 7341.63;
      this.fork = hash - Math.floor(hash);
      const age = t - count * 3.8 - 0.45 - 1.6 * this.fork;
      const offset = this.angle + 0.26 * Math.cos(this.fork * 64);
      const distance = 0.58 + 0.24 * this.fork;
      this.cellX = -Math.cos(offset) * distance;
      this.cellY = -Math.sin(offset) * distance;
      this.echo =
        Math.max(electric ? 0.32 + 0.66 * peak : 0, storm) *
        (wave(age * 7) + 0.63 * wave((age - 0.37) * 10) + 0.36 * wave((age - 1.15) * 6));
      this.glow = electric ? 0.05 + this.echo * 0.94 : 0.36 + 0.2 * Math.sin(t * 0.9) + 0.11 * Math.sin(t * 1.41);
    },
  };
}
