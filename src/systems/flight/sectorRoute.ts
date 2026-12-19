import { EXPEDITION, FLYBY_SECONDS, hasSurvey, surveyBit } from '@/config/expedition';
import type { RandomSource } from '@/utils/seededRandom';

// Shared by the atmospheric lead-in and the playable pass.
export const rotorAngle = (seconds: number) => seconds * 1.1;
export const terrainTime = (start: number, shadow: boolean) => start + (shadow ? -2 : 2);

/** Discovery sites pass on fixed bearings. Moving the ship never pushes a site away. */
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
    get surveyed() {
      return hasSurvey(surveys, this.bit);
    },
  }));
  let size = 0;

  function layout(width: number, height: number, seconds: number, boss: boolean) {
    size = Math.min(176, Math.min(width, height) * 0.29);
    for (const point of landmarks) {
      point.x = width * (0.5 + point.bearing);
      point.y = height * 0.38 + (seconds - point.site.start) * 69;
      point.visible = !boss && point.y > -size && point.y < height + size;
    }
    return size;
  }

  function discover(player: { x: number; y: number; isAlive: boolean }) {
    if (!player.isAlive) return;
    for (const point of landmarks) {
      if (!point.visible || point.surveyed) continue;
      if (Math.hypot(point.x - player.x, point.y - player.y) > size * 0.55) continue;
      surveys += point.bit;
      return { surveys, points: 250, point };
    }
  }

  function flybyAt(seconds: number) {
    return sites.find((site) => seconds >= site.start && seconds < site.start + FLYBY_SECONDS);
  }

  return { landmarks, layout, discover, flybyAt };
}
