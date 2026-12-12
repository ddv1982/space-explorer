import { getPlanetIntermissionProfile, RING } from '../src/scenes/planetIntermission/planetProfiles';

// Same linear sRGB -> ACES fit -> display transform as the shipyard's Three.js ACESFilmicToneMapping.
// Authored surface values are in 0..255 display units, with headroom above white for sun and lava.
function fit(v: number) {
  return (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.432951) + 0.238081);
}

function display(v: number) {
  return 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
}

export function filmic(rgb: number[]) {
  const [r, g, b] = rgb.map((c) => (Math.max(0, c) / 255) ** 2.2 / 0.6);
  const x = fit(0.59719 * r + 0.35458 * g + 0.04823 * b);
  const y = fit(0.076 * r + 0.90834 * g + 0.01566 * b);
  const z = fit(0.0284 * r + 0.13383 * g + 0.83777 * b);
  return [
    display(1.60475 * x - 0.53108 * y - 0.07367 * z),
    display(-0.10208 * x + 1.10813 * y - 0.00605 * z),
    display(-0.00327 * x - 0.07276 * y + 1.07602 * z),
  ];
}

// Intersect the ray from each sunlit point with the inclined ring plane. Work in planet radii,
// with +Y down the screen and +Z towards the viewer. The near half of the ring is below centre.
export function ringTransmission(level: number, sx: number, sy: number, sz: number) {
  const profile = getPlanetIntermissionProfile(level);
  if (!profile.rings) return () => 1;
  const angle = (profile.orbitTilt * RING.tiltScale * Math.PI) / 180;
  const cos = Math.cos(angle),
    sin = Math.sin(angle);
  const slope = RING.aspect / Math.sqrt(1 - RING.aspect ** 2);
  const incidence = sy * cos - sx * sin - slope * sz;
  return (x: number, y: number, z: number) => {
    const t = (slope * z - y * cos + x * sin) / incidence;
    if (t <= 0) return 1;
    const r = (Math.hypot(x + t * sx, y + t * sy, z + t * sz) * RING.radius) / RING.span;
    for (const [inner, outer] of RING.bands) {
      if (r < inner || r > outer) continue;
      const edge = Math.min(1, (r - inner) / 8, (outer - r) / 8);
      return 1 - edge * (0.36 + 0.05 * Math.sin(r * 0.52)) * (r > 680 ? 0.46 : Math.min(1, (r - 462) / 78));
    }
    return 1;
  };
}
