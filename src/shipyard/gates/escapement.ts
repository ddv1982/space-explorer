import * as THREE from 'three';
import { craftMaterials } from '../craft';
import { box, ellipsoid } from '../kit';
import { strip } from '../lightCraftParts';
import { cog, drum, hoop, lancet, stand, tower, truss, type GateModel } from './kit';

const palette = () =>
  craftMaterials({
    shell: '#c08a3e',
    coat: '#5a4038',
    accent: '#3f9c94',
    glow: '#ffc05a',
    hot: '#fff0c0',
    wear: 0.7,
    metalness: 0.42,
    calm: 0.4,
  });

/** Gearhaven: the town clock stands across the road. Its wheel turns between two bell towers. */
function far() {
  const m = palette();
  const parts: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const x = side * 37;
    parts.push(
      tower(x, -28, -8, 19, 15, 34, m.coat),
      box(x, 6.6, -8, 17, 1.6, 17, m.shell),
      tower(x, 7, -8, 14, 12.4, 18, m.coat),
      box(x, 25.6, -8, 15, 1.4, 15, m.shell),
      ...lancet(x, 9.6, -0.6, 6, 13, m.shell, m.dim),
      ...[-1.6, 1.6].map((i) => strip(x + i, 10, x + i, 22, 0.35, 0.8, m.dark, 0.4)),
      ...[13, 17].map((y) => strip(x - 3, y, x + 3, y, 0.35, 0.8, m.dark, 0.4)),
      // Open belfry with a bell in it, then a copper spire.
      ...[-1, 1].flatMap((k) => [
        drum(x + k * 5.4, 26, -3, 0.9, 11, m.shell),
        drum(x + k * 5.4, 26, -12, 0.9, 11, m.coat),
      ]),
      drum(x, 28.6, -7, 3.6, 5.4, m.shell, 1.7),
      ellipsoid(x, 34, -7, 1.7, 1.2, 1.7, m.edge),
      ellipsoid(x, 28.2, -7, 0.9, 0.9, 0.9, m.hot),
      box(x, 37.4, -8, 14, 1, 14, m.shell),
      tower(x, 38, -8, 12.6, 0.8, 15, m.accent),
      ellipsoid(x, 53.6, -8, 1, 1.5, 1, m.edge),
      ...[-22, -14, -6, 1].map((y) => box(x, y, -0.2, 16.6 - (y + 28) * 0.1, 0.5, 1, m.shell)),
      ...[-1, 1].flatMap((k) => lancet(x + k * 4, -10, 0.6, 2, 5, m.steel, m.lamp))
    );
  }
  parts.push(
    // The axle beam that carries the wheel.
    strip(-31, 27, 31, 27, 2.6, -13, m.coat, 2.4),
    ...Array.from({ length: 14 }, (_, i) => ellipsoid(-28 + i * 4.3, 27, -11.4, 0.4, 0.4, 0.3, m.edge))
  );
  return stand(parts);
}

/** Slim front posts and the bracket the pendulum hangs from. */
function near() {
  const m = palette();
  const parts: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const x = side * 41;
    parts.push(
      drum(x, -30, 0, 3.2, 78, m.coat, 2.3),
      ...[-24, -12, 0, 12, 24, 36].map((y) => hoop(x, y, 0, 3.3 - y * 0.012, 0.55, m.shell)),
      drum(x, 47, 0, 3.6, 2.4, m.shell, 2.6),
      ellipsoid(x, 51.4, 0, 1.9, 2.5, 1.9, m.lamp),
      hoop(x, 51, 0, 2.2, 0.3, m.shell),
      drum(x, 53.4, 0, 1.7, 2, m.accent, 0.2),
      strip(x, 34, x - side * 13, 46, 1.4, 0, m.shell, 1.4),
      hoop(x - side * 5.6, 45.4, 0, 2.6, 0.45, m.edge)
    );
    parts[parts.length - 1].rotation.x = 0;
  }
  const low = (x: number) => 46 + 2.4 * (1 - (x / 42) ** 2);
  parts.push(...truss(-40, 40, low, (x) => low(x) + 4, 0, 16, m.coat, m.shell));
  parts.push(box(0, 48.6, 1.4, 9, 6.4, 3, m.shell), ellipsoid(0, 48.6, 3.4, 1.6, 1.6, 1, m.hot));
  return stand(parts);
}

const skin = () => {
  const m = palette();
  return { rim: m.shell, web: m.coat, hub: m.edge, pin: m.hot };
};

function pendulum() {
  const m = palette();
  const root = new THREE.Group();
  root.add(
    strip(0, 29, 0, -18, 1, 0, m.shell, 1),
    ...[-1.4, 1.4].map((x) => strip(x, 24, x, -16, 0.4, 0.4, m.edge, 0.4)),
    ...[18, 8, -2, -12].map((y) => box(0, y, 0.5, 4.4, 0.7, 0.8, m.accent)),
    ellipsoid(0, 29, 0.6, 1.4, 1.4, 1, m.edge)
  );
  const bob = new THREE.Mesh(new THREE.CylinderGeometry(6.4, 6.4, 2, 56), m.shell);
  bob.rotation.x = Math.PI / 2;
  const face = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.2, 2.4, 48), m.accent);
  face.rotation.x = Math.PI / 2;
  for (const part of [bob, face]) part.position.y = -22;
  const lip = new THREE.Mesh(new THREE.TorusGeometry(5.3, 0.4, 8, 60), m.edge);
  lip.position.set(0, -22, 1.2);
  root.add(bob, face, lip, ellipsoid(0, -22, 1.4, 1.6, 1.6, 0.6, m.hot));
  return root;
}

export const escapementGate: GateModel = {
  far,
  near,
  parts: [() => cog(26, 36, 8, skin()), () => cog(24, 18, 6, { ...skin(), rim: palette().accent }), pendulum],
};
