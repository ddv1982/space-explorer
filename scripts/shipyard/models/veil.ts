import { Group } from 'three';
import {
  arcOutline,
  bossMaterials,
  bothSides,
  box,
  cylZ,
  engine,
  frustumZ,
  greebles,
  capitalShip,
  ringZ,
  sided,
  slab,
  strip,
  turret,
  vent,
} from './bossKit';

const colours = {
  breaker: ['#d08026', '#803328', '#ff5613'],
  gemini: ['#81defd', '#2957be', '#bf83ff'],
  harvester: ['#468371', '#273258', '#53ffbf'],
  architect: ['#dfb965', '#512441', '#ffd16b'],
};

// A common drive socket lets the articulated fittings land on every silhouette.
export function veilHull(role: keyof typeof colours) {
  const [armour, armourDark, glow] = colours[role];
  const m = bossMaterials({ armour, armourDark, glow, hot: '#fffbe5' });
  const hull = new Group();
  const twin = role === 'gemini',
    sun = role === 'architect';
  hull.add(box(0, -2, -1, 50, 12, 4, m.hull), greebles(m, 38, { x: 10, y: -7, w: 13, h: 10 }, 1, 19));
  const sides = new Group();
  bothSides(sides, (s) => {
    const x = s * 24;
    const wing = new Group();
    wing.add(engine(m, s * 14, -16, 0, 3), box(s * 14, -5, 0, 7, 16, 4, m.titanium));
    if (role === 'breaker') {
      wing.add(box(x, 1, 1, 16, 39, 7, m.hull), box(x, -7, 4, 14, 17, 5, m.armour), vent(m, x, -8, 7, 8, 10, 6, true));
      for (let i = 0; i < 4; i++)
        wing.add(
          box(s * (34 + (i % 2)), -12 + i * 9, 2, 9, 7, 6, m.titanium),
          strip(s * 37, -12 + i * 9, 5.2, 2, 5, m.glow)
        );
      wing.add(turret(m, x, 10, 5, 5, { barrels: 3, length: 11 }), engine(m, x, -20, 1, 5));
    } else if (twin) {
      wing.add(
        slab(
          sided(s, [
            [5, 15],
            [18, 10],
            [39, -21],
            [34, 2],
            [12, 17],
          ]),
          3,
          0.6,
          m.ceramic
        ),
        slab(
          sided(s, [
            [8, 2],
            [19, -13],
            [42, -23],
            [26, -4],
            [17, 5],
          ]),
          4,
          0.5,
          m.armour
        ),
        strip(s * 24, -7, 4.7, 1.3, 25, m.glow, -s * 0.85),
        vent(m, x, -6, 5, 5, 6, 4)
      );
    } else if (role === 'harvester') {
      wing.add(
        slab(
          sided(s, [
            [14, -14],
            [24, -23],
            [40, -7],
            [37, 13],
            [25, 25],
            [31, 8],
            [25, -3],
            [17, 4],
          ]),
          6,
          0.7,
          m.armour
        )
      );
      for (let i = 0; i < 4; i++)
        wing.add(
          box(s * (25 + i * 3), -13 + i * 3, 6, 2, 10, 1, m.titanium),
          strip(s * (25 + i * 3), -13 + i * 3, 7, 1, 7, m.glow)
        );
      wing.add(turret(m, s * 15, 4, 3, 4, { length: 12 }), engine(m, x, -21, 1, 3));
    } else {
      for (let i = 0; i < 5; i++) {
        const y = (i - 2) * 9;
        const tip = 42 - Math.abs(i - 2) * 6;
        wing.add(
          slab(
            sided(s, [
              [9, y - 4],
              [tip - 3, y - 3],
              [tip, y],
              [13, y + 4],
            ]),
            3,
            0.45,
            i % 2 ? m.armourDark : m.armour
          ),
          strip(s * (tip - 6), y, 3.8, 6, 1, m.glow)
        );
      }
      wing.add(slab(sided(s, arcOutline(0, 0, 19, 23, -1.15, 1.15)), 3, 0.4, m.ceramic, 4));
    }
    return wing;
  });
  hull.add(sides);
  if (twin)
    hull.add(
      slab(
        [
          [0, 26],
          [12, -6],
          [0, -19],
          [-12, -6],
        ],
        6,
        0.65,
        m.armour
      ),
      strip(0, 16, 7, 1.4, 11, m.hot)
    );
  const r = sun ? 16 : twin ? 9 : 13;
  hull.add(
    frustumZ(0, 0, 4, r - 2, r, 7, m.armourDark, 8),
    ringZ(0, 0, 8, r - 2, 1, m.titanium),
    cylZ(0, 0, 8, r - 4, 2, m.recess),
    ringZ(0, 0, 9, r - 4, 0.75, m.glow),
    cylZ(0, 0, 9, 4, 2, m.hot)
  );
  if (sun) hull.add(ringZ(0, 0, 7, 23, 0.64, m.glow), ringZ(0, 0, 6, 25, 0.45, m.titanium));
  return capitalShip(hull, m, twin ? 11 : sun ? 24 : 15, twin ? 8 : sun ? 13 : 11, twin ? 0.65 : sun ? 0 : 0.18);
}
