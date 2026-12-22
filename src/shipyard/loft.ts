import * as THREE from 'three';

/** One station along a hull: centre, half width, half height. */
export type Ring = readonly [x: number, y: number, z: number, w: number, h: number];

interface LoftOptions {
  /** 2 is an ellipse. Higher values square the shoulders. */
  power?: number;
  /** Keep only this stretch of the spine, 0–1. */
  from?: number;
  to?: number;
  /** Extra half width and height, so a plate sits over the hull below it. */
  lift?: number;
  /** How much the ends of a lifted plate tuck back in. */
  tuck?: number;
  steps?: number;
  around?: number;
}

function station(rings: readonly Ring[], t: number): Ring {
  const at = Math.min(rings.length - 1.0001, Math.max(0, t * (rings.length - 1)));
  const i = Math.floor(at);
  const u = at - i;
  const [a, b, c, d] = [rings[Math.max(0, i - 1)], rings[i], rings[i + 1], rings[Math.min(rings.length - 1, i + 2)]];
  return b.map((_, k) => {
    const v =
      0.5 *
      (2 * b[k] +
        (c[k] - a[k]) * u +
        (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u +
        (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u * u * u);
    return k > 2 ? Math.max(0.02, v) : v;
  }) as unknown as Ring;
}

/** A smooth hull skinned over stations. Its section stands across the spine, seen from above. */
export function loft(rings: readonly Ring[], material: THREE.Material, options: LoftOptions = {}) {
  const { power = 2.6, from = 0, to = 1, lift = 0, tuck = 0, steps = 30, around = 28 } = options;
  const position: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const t = from + (to - from) * u;
    const [x, y, z, w, h] = station(rings, t);
    const [ax, ay] = station(rings, Math.max(0, t - 0.01));
    const [bx, by] = station(rings, Math.min(1, t + 0.01));
    const length = Math.hypot(bx - ax, by - ay) || 1;
    const nx = (by - ay) / length;
    const ny = -(bx - ax) / length;
    const end = lift ? Math.min(1, Math.min(u, 1 - u) * 14) : 1;
    const grow = lift * (1 - tuck * (1 - end));
    for (let j = 0; j <= around; j++) {
      const a = (j / around) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const across = Math.sign(c) * Math.abs(c) ** (2 / power) * (w + grow);
      const up = Math.sign(s) * Math.abs(s) ** (2 / power) * (h + grow);
      position.push(x + nx * across, y + ny * across, z + up);
    }
  }
  const row = around + 1;
  for (let i = 0; i < steps; i++)
    for (let j = 0; j < around; j++) {
      const k = i * row + j;
      index.push(k, k + row, k + 1, k + 1, k + row, k + row + 1);
    }
  // Close both ends so a cut plate shows its thickness.
  for (const [end, flip] of [
    [0, true],
    [steps, false],
  ] as const) {
    const centre = position.length / 3;
    const [x, y, z] = station(rings, from + (to - from) * (end / steps));
    position.push(x, y, z);
    for (let j = 0; j < around; j++) {
      const k = end * row + j;
      index.push(...(flip ? [centre, k, k + 1] : [centre, k + 1, k]));
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, material);
}

/** Overlapping armour courses along one spine. */
export function shells(
  rings: readonly Ring[],
  cuts: readonly number[],
  materials: readonly THREE.Material[],
  options: LoftOptions = {}
) {
  const { lift = 0.5 } = options;
  return cuts.slice(1).map((to, i) =>
    loft(rings, materials[i % materials.length], {
      tuck: 0.8,
      steps: 12,
      ...options,
      from: cuts[i] + 0.006,
      to: to - 0.006,
      lift: lift * (1 + 0.35 * (i % 2)),
    })
  );
}

/** Mirror stations to the other side. */
export function mirrorRings(rings: readonly Ring[], side: number): Ring[] {
  return rings.map(([x, y, z, w, h]) => [x * side, y, z, w, h] as const);
}
