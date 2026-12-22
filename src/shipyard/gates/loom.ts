import * as THREE from 'three';
import { craftMaterials } from '../craft';
import { box, ellipsoid } from '../kit';
import { strip } from '../lightCraftParts';
import { cog, drum, hoop, stand, truss, type GateModel } from './kit';

export const sunIron = () => ({
  ...craftMaterials({
    shell: '#d0a04a',
    coat: '#3d4350',
    accent: '#c8553a',
    glow: '#ffc04a',
    hot: '#fff3cf',
    wear: 0.7,
    metalness: 0.35,
    calm: 0.4,
  }),
  sail: new THREE.MeshPhysicalMaterial({
    color: '#f0a733',
    roughness: 0.34,
    metalness: 0.45,
    clearcoat: 0.6,
    emissive: '#c25a08',
    emissiveIntensity: 0.4,
    side: THREE.DoubleSide,
  }),
  thread: new THREE.MeshStandardMaterial({ color: '#7a4a10', emissive: '#ffb53a', emissiveIntensity: 1.3 }),
});
type Loom = ReturnType<typeof sunIron>;
type Corner = readonly [number, number];

/** A sail between three points, bellied by the light, with its seams sewn on. */
export function sail(a: Corner, b: Corner, c: Corner, z: number, belly: number, m: Loom) {
  const n = 22;
  const at = (u: number, v: number) => {
    const s = 1 - u - v;
    const full = 27 * u * v * s;
    const pull = 4 * (u * s + v * s) * 0.12;
    const mx = (a[0] + b[0] + c[0]) / 3,
      my = (a[1] + b[1] + c[1]) / 3;
    const x = a[0] * s + b[0] * u + c[0] * v,
      y = a[1] * s + b[1] * u + c[1] * v;
    return new THREE.Vector3(x + (mx - x) * pull * 0.5, y + (my - y) * pull * 0.5, z + full * belly);
  };
  const position: number[] = [];
  const put = (...points: THREE.Vector3[]) => points.forEach((p) => position.push(p.x, p.y, p.z));
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n - i; j++) {
      put(at(i / n, j / n), at((i + 1) / n, j / n), at(i / n, (j + 1) / n));
      if (j < n - i - 1) put(at((i + 1) / n, j / n), at((i + 1) / n, (j + 1) / n), at(i / n, (j + 1) / n));
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.computeVertexNormals();
  const seam = (from: (t: number) => [number, number], skin: THREE.Material, wide: number) =>
    new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(
          Array.from({ length: 13 }, (_, i) => at(...from(i / 12)).add(new THREE.Vector3(0, 0, 0.2)))
        ),
        40,
        wide,
        6
      ),
      skin
    );
  return [
    new THREE.Mesh(geometry, m.sail),
    ...[0.2, 0.4, 0.6, 0.8].map((k) => seam((t) => [k * (1 - t), k * t], m.accent, 0.16)),
    ...[0.33, 0.66].map((k) => seam((t) => [t * k, t * (1 - k)], m.shell, 0.13)),
    seam((t) => [t, 0], m.edge, 0.34),
    seam((t) => [0, t], m.edge, 0.34),
    seam((t) => [1 - t, t], m.edge, 0.34),
  ];
}

/** Hive Lathe: the sun loom. Sails leave it the way cloth leaves a frame, and the road passes under the warp. */
function far() {
  const m = sunIron();
  const parts: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const x = side * 27;
    parts.push(
      // Raked twin masts on a splayed foot.
      strip(x + side * 6, -30, x, 56, 3.2, -9, m.coat, 3.6),
      strip(x - side * 1, -30, x, 48, 2, -5, m.shell, 2),
      strip(x + side * 17, -30, x + side * 1.4, 24, 2.2, -11, m.coat, 2.4),
      ...[-20, -10, 0, 10, 20, 30, 40].map((y) =>
        box(x + side * (3 - y * 0.05), y, -5.6, 9 - y * 0.08, 1.1, 2, y % 20 ? m.shell : m.accent)
      ),
      ellipsoid(x, 56, -8, 1.7, 1.7, 1.7, m.hot),
      hoop(x, 53.6, -8, 2.4, 0.5, m.edge),
      // Mainsail outside, a smaller one drawn in over the road.
      ...sail([x + side * 1, 55], [x + side * 19.6, 8], [x + side * 3, -2], -14, 7, m),
      ...sail([x - side * 1.6, 51], [x - side * 3, 27], [x - side * 21, 45], -12, 4, m),
      strip(x + side * 3, -3, x + side * 20, 8, 0.9, -13, m.shell, 0.9)
    );
  }
  parts.push(
    ...truss(
      -28,
      28,
      () => 24,
      () => 28.4,
      -8,
      16,
      m.coat,
      m.shell
    ),
    // The finished cloth's own light runs along the beam.
    strip(-26, 23, 26, 23, 0.7, -5.8, m.lamp, 0.6),
    // Warp threads fan out from the beam to the anchor posts.
    ...Array.from({ length: 34 }, (_, i) => {
      const k = i < 17 ? -1 : 1,
        t = (i % 17) / 16;
      return strip(k * (3 + t * 22), 23, k * (20.5 + t * 4.6), -14 + t * 2, 0.17, -7 + t, m.thread, 0.17);
    }),
    ...[-1, 1].map((k) => strip(k * 19.6, -14, k * 26.6, -11, 1.4, -6, m.shell, 1.6))
  );
  return stand(parts);
}

function near() {
  const m = sunIron();
  const parts: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const x = side * 42;
    parts.push(
      strip(x, -30, x - side * 3, 46, 2.4, 0, m.coat, 2.8),
      strip(x - side * 1.7, -30, x - side * 4.5, 42, 0.8, 1.4, m.shell, 1),
      ...[-18, -4, 10, 24, 38].map((y) => box(x - side * (0.5 + (y + 30) * 0.04), y, 0.6, 4.6, 1.2, 3.4, m.accent)),
      hoop(x - side * 3, 47, 0, 2.2, 0.5, m.edge),
      ellipsoid(x - side * 3, 48.4, 0, 1.6, 1.9, 1.6, m.lamp),
      // Bobbins ready on their pegs.
      ...[2, 16].flatMap((y) => [
        drum(x - side * 5.6, y, 1, 1.3, 5, m.accent),
        ...[0.7, 1.6, 2.5, 3.4, 4.3].map((k) => hoop(x - side * 5.6, y + k, 1, 1.35, 0.36, m.thread)),
        drum(x - side * 5.6, y - 0.7, 1, 2.2, 0.8, m.shell),
        drum(x - side * 5.6, y + 5, 1, 2.2, 0.8, m.shell),
      ]),
      ...sail([x - side * 3, 44], [x - side * 4, 29], [x - side * 18, 47.6], 0, 2, m)
    );
  }
  const sag = (x: number) => 49.5 - 2.6 * (1 - (x / 39) ** 2);
  for (let i = 0; i < 24; i++) {
    const a = -39 + (78 * i) / 24,
      b = -39 + (78 * (i + 1.08)) / 24;
    parts.push(strip(a, sag(a), b, sag(b), 0.6, 0, m.steel, 0.6));
    if (i % 3 === 1) parts.push(ellipsoid(a, sag(a) - 1.6, 0, 0.7, 1, 0.7, m.hot));
  }
  return stand(parts);
}

/** A reel wound with a kilometre of sunlight. */
function reel() {
  const m = sunIron();
  const wheel = cog(26, 30, 6, { rim: m.shell, web: m.coat, hub: m.edge, pin: m.hot });
  for (const r of [9, 11, 13, 15, 17]) {
    const wound = new THREE.Mesh(new THREE.TorusGeometry(r, 0.75, 8, 80), m.thread);
    wound.position.z = -1;
    wheel.add(wound);
  }
  return wheel;
}

/** The shuttle carries the weft from one side of the road to the other. */
function shuttle() {
  const m = sunIron();
  const root = new THREE.Group();
  const hull = ellipsoid(0, -20, 0, 14, 3.4, 3, m.shell);
  root.add(
    strip(-0.5, 29, -8, -18, 0.5, 0, m.steel, 0.5),
    strip(0.5, 29, 8, -18, 0.5, 0, m.steel, 0.5),
    ellipsoid(0, 29, 0, 1.3, 1.3, 1, m.edge),
    hull,
    box(0, -20, 2.6, 13, 2.6, 1.2, m.dark),
    ...Array.from({ length: 9 }, (_, i) => drum(-5.4 + i * 1.35, -21.1, 3.2, 0.55, 2.2, m.thread)),
    ...[-1, 1].map((k) => ellipsoid(k * 13.6, -20, 0, 1.6, 0.9, 0.9, m.hot)),
    ...[-1, 1].map((k) => strip(k * 8, -22.6, k * 8, -17.4, 1, 2, m.accent, 1.6))
  );
  return root;
}

export const loomGate: GateModel = { far, near, parts: [reel, shuttle] };
