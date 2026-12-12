import { EXPEDITION, FLYBY_SECONDS, surveyBit } from '@/config/expedition';
import type { RandomSource } from '@/utils/seededRandom';

export function wrap(value: number, span: number) {
  return value - Math.floor(value / span + 0.5) * span;
}

/** Steering moves the chart under the ship. Only travel time controls patrol arrivals. */
export function createSectorRoute(level: number, surveys: number, random: RandomSource) {
  const sites = EXPEDITION[level - 1].sites;
  const landmarks = sites.map((site, index) => ({
    site,
    bit: surveyBit(level, index),
    bearing: (random() * 0.16 + 0.17) * ((level + index) % 2 ? -1 : 1),
    angle: random() * Math.PI,
    x: 0,
    y: 0,
    visible: false,
  }));
  const chart = { x: 0, y: 0, dx: 0, dy: 0, width: 0, height: 0, size: 0 };
  let driftX = 0,
    driftY = 0;

  function advance(delta: number, courseX: number, courseY: number) {
    const dt = Math.min(delta, 100) / 1000;
    const ease = 1 - Math.exp(-dt * 5.5);
    driftX += (courseX * 265 - driftX) * ease;
    driftY += (courseY * 172 - driftY) * ease;
    chart.dx = driftX * dt;
    chart.dy = driftY * dt;
    chart.x += chart.dx;
    chart.y += chart.dy;
  }

  function layout(width: number, height: number, seconds: number, boss: boolean) {
    chart.width = Math.max(1.7 * width, 1120);
    chart.height = Math.max(1350, height * 1.9);
    const size = Math.min(176, Math.min(width, height) * 0.29);
    chart.size = size;
    for (const point of landmarks) {
      point.x = width / 2 + wrap(point.bearing * width - chart.x, chart.width);
      point.y = height * 0.38 + (seconds - point.site.start) * 69 - chart.y;
      point.visible = !boss && point.x > -size && point.x < width + size && point.y > -size && point.y < height + size;
    }
  }

  function discover(player: { x: number; y: number; isAlive: boolean }) {
    if (!player.isAlive) return;
    for (const point of landmarks) {
      if (!point.visible || surveys & point.bit) continue;
      if (Math.hypot(point.x - player.x, point.y - player.y) > chart.size * 0.55) continue;
      surveys |= point.bit;
      return { surveys, points: 250, point };
    }
  }

  function flybyAt(seconds: number) {
    return sites.find((site) => seconds >= site.start && seconds < site.start + FLYBY_SECONDS);
  }

  return { chart, landmarks, advance, layout, discover, flybyAt };
}
