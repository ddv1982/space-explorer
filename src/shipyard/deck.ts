import * as THREE from 'three';
import { MATERIALS, box, slab } from './kit';
import { ringZ, cylZ, strand } from './bossKit';

// Looking up the slipway from astern. The two engine throats sit over a slotted heat sink.
export function buildDeck() {
  const dock = new THREE.Group();
  const floor = new THREE.Group();
  const alloy = MATERIALS.titanium(),
    graphite = MATERIALS.recess(),
    slate = MATERIALS.armour('#334760'),
    trim = MATERIALS.edge(),
    amber = MATERIALS.glow('#ff831d', 1.55),
    ice = MATERIALS.glow('#67ecff', 2.1);
  floor.rotation.x = -1.2;
  floor.position.y = -16;
  dock.add(floor);
  floor.add(
    slab(
      [
        [-19, 24],
        [19, 24],
        [29, -21],
        [23, -27],
        [-23, -27],
        [-29, -21],
      ],
      1,
      0.32,
      graphite
    )
  );
  for (const side of [-1, 1]) {
    const x = (n: number) => n * side;
    for (let i = 0; i < 9; i++) {
      const y = 20.8 - i * 5.45,
        u = 18.6 + 1.02 * i;
      floor.add(box(x(u / 2), y, 1.08, u - 0.2, 5.25, 0.25, i % 3 ? slate : alloy));
      for (let j = 0; j < 4; j++) floor.add(box(x(u - 2), y - 1.6 + j, 1.35, 2.4, 0.48, 0.33, graphite));
      floor.add(strand(x(u - 5.8), y + 2, x(u - 4.1), y - 0.7, 1.38, 0.42, i % 3 ? amber : trim));
    }
    for (const offset of [0, 1.4])
      floor.add(
        strand(x(10 + offset), 23, x(18 + offset), -26, 1.3, 1.15, graphite),
        strand(x(10 + offset), 23, x(18 + offset), -26, 1.52, offset ? 0.19 : 0.38, offset ? trim : ice)
      );
    // Hydraulic towers with paired rails, service ladders and a cantilevered lamp.
    const tower = new THREE.Group();
    tower.position.set(x(21.3), 7, 1.6);
    floor.add(tower);
    tower.add(
      box(0, 0, 10, 3.8, 5.5, 20, alloy),
      box(0, -2.8, 10, 2.4, 0.4, 19, graphite),
      box(0, 0, 20, 4.6, 6.2, 1.6, slate),
      box(-x(2.5), -0.7, 19, 6, 2.2, 1.12, slate),
      box(-x(4), -1.88, 19, 2.7, 0.3, 0.38, ice),
      box(0, -3, 20, 3.1, 0.38, 0.35, amber)
    );
    for (let j = 0; j < 6; j++) {
      const z = 1 + j * 3;
      tower.add(
        box(0, -3.1, z + 0.8, 1.2, 0.36, 0.29, ice),
        box(0, -3, z, 3.96, 0.5, 0.5, slate),
        box(x(1.7), -2.95, z + 1, 0.3, 0.4, 2.78, trim)
      );
    }
    for (const i of [-1, 1]) tower.add(box(i * 1.12, -3.16, 10, 0.23, 0.3, 18, alloy));
    for (let i = 0; i < 3; i++) {
      const lamp = new THREE.PointLight(i === 0 ? '#84f7ff' : '#1390ff', i === 0 ? 36 : 8, 13, 2);
      lamp.position.set(x(3.1), -8 - i * 4, 4.5);
      floor.add(lamp);
    }
  }
  floor.add(
    cylZ(0, -6, 1.54, 16, 0.6, alloy, 80),
    ringZ(0, -6, 1.98, 15.2, 0.22, trim),
    cylZ(0, -6, 1.96, 14.4, 0.44, graphite, 80)
  );
  for (let i = 0; i < 33; i++) {
    const y = (i - 16) * 0.82,
      width = Math.sqrt(14 * 14 - y * y) * 2;
    floor.add(box(0, y - 6, 2.21, width, 0.53, 0.31, alloy));
    if (i % 3 === 0)
      for (const side of [-1, 1]) floor.add(box(side * (width * 0.5 - 0.8), y - 6, 2.4, 0.96, 0.3, 0.08, amber));
  }
  return dock;
}
