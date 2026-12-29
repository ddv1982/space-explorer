import { expect, test } from 'bun:test';
import { answers, bows, crystalStag, leaves } from '../src/config/wonders/crystalStag';
import { anticipation } from '../src/systems/exploration/forces';
import { framed, hillside, lens } from '../src/systems/exploration/framing';
import type { Rover } from '../src/systems/exploration/rover';
import { terrain } from '../src/systems/exploration/terrain';
import { ease } from '../src/systems/flight/passage';
import { surfaces } from '../src/config/surfaces';
import { wonderStage } from './helpers/wonderStage';

const { buildTerrain } = await import('../src/scenes/surface/terrainMesh');
const { livingChoir } = await import('../src/scenes/surface/wonders/livingChoir');
const tempo = { ripple: 11, gaze: 28, descent: 40, greeting: 17, met: bows + 3 };
const kinds = ['ripple', 'gaze', 'descent', 'greeting'] as const;
const stage = (width?: number, height?: number) => wonderStage({ tempo, view: livingChoir }, 7, width, height);
const legs = ['uKneeA', 'uKneeB', 'uKneeC', 'uKneeD'];
/** How far the tips of the near antler reach forward (0) or up (1), from the same points as in the shader. */
const tines = [...crystalStag.matchAll(/shard\(p,vec2\([^)]*\),vec2\(([^,]*),([^)]*)\)/g)].map((m) => [+m[1], +m[2]]);
const tip = ([hx, hy, c, s]: number[], axis = 0) =>
  Math.max(
    ...tines.map(([x, y]) => {
      const u = x + 0.01,
        v = y + 0.06;
      return axis ? hy + u * s + v * c : hx + u * c - v * s;
    })
  ) + 0.02;
const screens = [
  [240, 1500],
  [320, 568],
  [390, 844],
  [768, 600],
  [840, 480],
  [568, 320],
  [844, 390],
  [1280, 720],
  [3840, 1080],
];

test('all of it stands in the picture when it bows, wherever you are', () => {
  for (const [w, h] of screens)
    for (const at of [0.1, 0.42, 0.9])
      for (const way of [1, -1])
        for (const time of [0, 100]) {
          const { rover, show } = stage(w, h);
          rover.direction = way;
          for (let age = bows; age < leaves; age += 0.5) {
            const { uStag, uHead, uGlow } = show('descent', age, time, 20, at).uniforms;
            const [x, y, size, looks] = uStag;
            expect(looks).toBe(way);
            // From its tail to the tips of its antlers, and all of them below the top.
            expect(y + (0.68 + tip(uHead, 1)) * size).toBeLessThan(0.5);
            // On an even road also below the buttons.
            if (age > bows + 1.5 && age < leaves - 4)
              expect((0.68 + tip(uHead, 1)) * size - 0.19).toBeLessThan(0.5 - (w <= 840 && h >= 480 ? 128 : 72) / h);
            expect(way * x - 0.47 * size).toBeGreaterThan((-0.5 * w) / h);
            expect(way * x + tip(uHead) * size).toBeLessThan((0.5 * w) / h);
            expect(uGlow[3]).toBeGreaterThan(0.9);
            if (age > bows + 2 && age < leaves - 4) expect(uHead[1]).toBeLessThan(0.3);
          }
        }
});

test('the calf stays on the open side of the rover when the ship is nearby', () => {
  for (const side of [-1, 1]) {
    const { rover, show } = stage();
    rover.relocate(rover.landing - 186 + side * 186);
    const { uStag, uYoung } = show('descent', answers + 1, 100, 19, 0.5).uniforms;
    expect(side * uStag[0]).toBeGreaterThan(0);
    expect(side * uYoung[0]).toBeGreaterThan(0);
  }
});

test('when it lifts its head it stands ahead of you and looks at you', () => {
  for (const [w, h] of screens)
    for (const way of [1, -1]) {
      const { rover, show } = stage(w, h);
      rover.direction = way;
      const grazing = show('gaze', 6, 100).uniforms.uHead[1];
      const { uStag, uHead } = show('gaze', 16, 100).uniforms;
      expect(uHead[1]).toBeGreaterThan(grazing + 0.4);
      expect(uStag[3]).toBe(-way);
      expect(way * uStag[0]).toBeGreaterThan(0);
      expect(way * uStag[0] + 0.47 * uStag[2]).toBeLessThan((0.5 * w) / h);
      expect(way * uStag[0] - 0.9 * uStag[2]).toBeGreaterThan((-0.5 * w) / h);
    }
});

test('a hoof never slides on the ground, from the first step to the last, and no leg comes apart', () => {
  expect(tines.length).toBe(12);
  for (const [name, body, at, big] of [
    ['uKnee', 'uStag', 0, 2],
    ['uCalf', 'uYoung', 0, 1],
  ] as const) {
    const { show } = stage();
    let last: Record<string, number[]> | undefined;
    for (let i = 2.5 * 60; i < 40 * 60; i++) {
      const u = show('descent', i / 60, 100).uniforms;
      let up = 0;
      for (const leg of ['A', 'B', 'C', 'D']) {
        const [kx, ky, x, y] = u[name + leg];
        const front = leg === 'A' || leg === 'C';
        const hip = front ? [0.23, -0.06] : [-0.2, -0.2];
        expect(Math.hypot(kx - hip[0], ky - hip[1])).toBeCloseTo(front ? 0.335 : 0.255, 3);
        expect(Math.hypot(x - kx, y - ky)).toBeCloseTo(front ? 0.31 : 0.285, 3);
        if (y > -0.6799) up++;
        // The young one is moved into place before it can be seen.
        if (!last || (name === 'uCalf' && !last.uYoung[2])) continue;
        const [, , wasX, wasY] = last[name + leg];
        if (y < -0.67999 && wasY < -0.67999)
          expect(Math.abs(u[body][at] + x * u[body][big] - last[body][at] - wasX * last[body][big])).toBeLessThan(2e-5);
      }
      expect(up).toBeLessThan(2);
      // Four hooves on the ground while it bows.
      if (name === 'uKnee' && i > 15.6 * 60 && i < leaves * 60) expect(up).toBe(0);
      last = u;
    }
  }
});

test('a window that changes a little does not move it, and it does not follow you once it has set out', () => {
  const { show, resize } = stage();
  show('descent', 1, 100, 19, 0.4);
  const before = show('descent', bows + 3, 100, 19, 0.4);
  resize(1281, 720);
  const after = show('descent', bows + 3, 100, 19, 0.58);
  expect(after.uniforms.uStag[0]).toBeCloseTo(before.uniforms.uStag[0], 2);
  expect(after.aura.x).toBeCloseTo(before.aura.x, 2);
});

test('none of its hooves hangs in the air on a slope', () => {
  for (const at of [500, 800, 1500, 2200, 3100, 4700, 6400])
    for (const time of [0, 100]) {
      const { rover, show } = stage();
      rover.x = at;
      const { uStag, uYoung, uShow } = show('descent', answers + 1, time).uniforms;
      for (let u = -0.42; u <= 0.42; u += 0.12) {
        for (const [middle, ground, size] of [uStag, [uYoung[0], uShow[1], uYoung[1]]]) {
          const x = rover.x - 0.42 * 1280 + 640 + (middle + u * size) * 720;
          // The stage puts the ground line at 0.7 of the height.
          expect(ground).toBeLessThan(rover.surface(x) / 720 - 0.2 + 0.005);
        }
      }
    }
});

test('while you drive they neither bob over your bumps nor hang in the air', () => {
  // The camera of the road: it rises with the ground under the rover.
  const w = 1280,
    h = 720,
    z = 1.125;
  for (const at of [1200, 5000, 10200, 13500])
    for (const drive of [1, -1])
      for (const boost of [false, true]) {
        const { rover, visitor, scenery } = stage(w, h);
        rover.relocate(at);
        rover.direction = drive;
        let last: number[] | undefined;
        let lowest = 999,
          hidden = 0;
        const deep: number[] = [];
        const travel = [0, 0],
          moved = [0, 0];
        for (let i = 12 * 60; i < 38 * 60; i++) {
          const t = i / 60;
          rover.step(1 / 60, { drive: t > 14 ? drive : 0, boost: boost && t > 14, brake: false, lift: 0 }, 0, 19);
          visitor.pose('descent', t);
          const left = rover.x - (0.46 * w) / z,
            base = 0.72 * h + lens(rover) * z;
          const { uStag, uShow, uYoung } = scenery(left, base, z, 100 + t);
          // A long jump lifts the camera, and then all of the land goes down together.
          const pan = ((lens(rover) - framed(rover, rover.x)) * z) / h;
          const now = [uStag[1] + pan, uShow[1] + pan];
          [
            [uStag[0], uStag[1], uStag[2]],
            [uYoung[0], uShow[1], uYoung[1]],
          ].forEach(([x, y, size], k) => {
            let clear = 999,
              crest = -9;
            for (let u = -0.42; u <= 0.42; u += 0.12) {
              const ground = 0.5 - (base - rover.surface(left + (w / 2 + (x + u * size) * h) / z) * z) / h;
              clear = Math.min(clear, (ground - y) * h);
              crest = Math.max(crest, ground);
            }
            lowest = Math.min(lowest, clear);
            // From its hooves to the top of its head the young one is 1.13 high.
            if (k && uYoung[2]) hidden = Math.max(hidden, (crest - y) / size);
            if (!k && t > 14) deep.push(clear);
            if (!last || t < 14) return;
            moved[k] = Math.max(moved[k], Math.abs(now[k] - last[k]) * h);
            travel[k] += Math.abs(now[k] - last[k]) * h;
          });
          last = now;
        }
        // Two pixels for the grass between the places that it looks at.
        expect(lowest).toBeGreaterThan(-2);
        // It drifts slowly instead of following every bump, and its legs do not sink out of sight.
        deep.sort((a, b) => a - b);
        expect(travel[0] / 24).toBeLessThan(26);
        expect(travel[1] / 24).toBeLessThan(62);
        expect(hidden).toBeLessThan(1);
        expect(deep[deep.length >> 1]).toBeLessThan(75);
        expect(moved[0]).toBeLessThan(3.3);
        expect(moved[1]).toBeLessThan(4.6);
      }
});

const anything: unknown = new Proxy(() => {}, { get: () => anything, apply: () => anything });
const mesh = buildTerrain(anything as Parameters<typeof buildTerrain>[0], surfaces[6], [], false, true);
/** The camera of the 3D ground, worked out on its own: a plain lens that looks down on the road. */
function camera(rover: Rover, left: number, base: number, z: number, w: number, h: number) {
  const away = h / z / (2 * Math.tan(0.292)),
    dx = left + w / 2 / z,
    centre = (base - h / 2) / z;
  const eye = [centre + away * Math.sin(0.236), away * Math.cos(0.236)];
  const project = (x: number, y: number, d: number) => {
    const up = y - eye[0],
      back = d - eye[1];
    const depth = -up * Math.sin(0.236) - back * Math.cos(0.236),
      scale = h / 2 / Math.tan(0.292) / depth;
    return [
      w / 2 + (x - dx) * scale,
      h / 2 - (up * Math.cos(0.236) - back * Math.sin(0.236)) * scale,
      (z * away) / depth,
    ];
  };
  const y = mesh.height(rover.x, 0),
    [qx, qy, zoom] = project(rover.x, y, 0);
  return {
    left: rover.x - qx / zoom,
    base: qy + y * zoom,
    z: zoom,
    /** The highest drawn ground in one column of the picture. */
    top(column: number) {
      let top = Infinity;
      for (const d of [-180, -148, -118, -92, -68, -48, -36, -24, 0]) {
        const near = Math.round((dx + (column - w / 2) / z) / 16);
        let last: number[] | undefined;
        for (let i = near - 40; i <= near + 40; i++) {
          const now = project(i * 16, mesh.height(i * 16, d), d);
          if (last && last[0] <= column && now[0] > column)
            top = Math.min(top, last[1] + ((now[1] - last[1]) * (column - last[0])) / (now[0] - last[0]));
          last = now;
        }
      }
      return top;
    },
  };
}
/** Far away they stand on what you see of the ground: not in the air, and never lost behind a hill. */
function onTheGround(top: (column: number) => number, w: number, h: number, u: Record<string, number[]>) {
  for (const [x, y, size] of [u.uStag, [u.uYoung[0], u.uShow[1], u.uYoung[1]]]) {
    let low = -Infinity,
      crest = Infinity;
    for (let k = -0.42; k <= 0.42; k += 0.14) {
      const ground = top(w / 2 + (x + k * size) * h);
      low = Math.max(low, ground);
      crest = Math.min(crest, ground);
    }
    const hoof = (0.5 - y) * h;
    expect(hoof).toBeGreaterThan(low - 4);
    // The top of its head is at 1.13.
    expect((hoof - crest) / (size * h)).toBeLessThan(1.05);
  }
}

test('they stand on the ground that you see, on every screen', () => {
  for (const [w, h, wide] of [
    [1280, 720, 1],
    [3840, 1080, 0.75],
    [390, 844, 1],
  ])
    for (const [places, way] of [
      [[-2500, 800, 2200, 3700, 4996, 7400, 8592, 9500, 13300], 1],
      [[1500, 5662, 8437, 12900, 16000], -1],
    ] as const)
      for (const at of places)
        for (const deep of [false, true]) {
          const { rover, visitor, scenery } = stage(w, h);
          rover.relocate(at);
          rover.direction = way;
          const z = Math.max(w / 3900, Math.min(w / 560, h / 640) * wide);
          const flat = { left: at - (0.46 * w) / z, base: 0.72 * h + lens(rover) * z, z };
          const view = deep ? camera(rover, flat.left, flat.base, z, w, h) : flat;
          const top = deep
            ? camera(rover, flat.left, flat.base, z, w, h).top
            : (column: number) => flat.base - rover.surface(flat.left + column / z) * z;
          for (const [kind, from, until] of [
            ['greeting', 1, 16.5],
            // Until they walk out of the picture; the young one can be seen from 19 on.
            ['descent', 19, 33],
          ] as const)
            for (let t = from; t < until; t += kind === 'descent' ? 0.7 : 1.5) {
              visitor.pose(kind, t);
              onTheGround(top, w, h, scenery(view.left, view.base, view.z, 100 + t, deep));
            }
        }
});

test('you see both of them on the ground while you drive on', () => {
  const w = 1280,
    h = 720,
    z = 1.125;
  for (const at of [1200, 8000, 13500])
    for (const drive of [1, -1])
      for (const boost of [false, true]) {
        const { rover, visitor, scenery } = stage(w, h);
        rover.relocate(at);
        rover.direction = drive;
        for (let i = 0; i < 20 * 60; i++) {
          rover.step(1 / 60, { drive: i > 60 ? drive : 0, boost: boost && i > 60, brake: false, lift: 0 }, 0, 19);
          if (i % 2) continue;
          const t = 14 + i / 60;
          visitor.pose('descent', t);
          const view = camera(rover, rover.x - (0.46 * w) / z, 0.72 * h + lens(rover) * z, z, w, h);
          const uniforms = scenery(view.left, view.base, view.z, 100 + t, true);
          if (t > 19 && i % 20 === 0) onTheGround(view.top, w, h, uniforms);
        }
      }
});

test('far away they stay calm too while you drive', () => {
  const w = 1280,
    h = 720,
    z = 1.125;
  for (const at of [1200, 5000, 10200, 13500])
    for (const [drive, deep] of [
      [1, false],
      [-1, false],
      [1, true],
      [-1, true],
    ] as const) {
      const { rover, visitor, scenery } = stage(w, h);
      rover.relocate(at);
      let last: number[] | undefined;
      let most = 0,
        sum = 0;
      for (let i = 0; i < 16 * 60; i++) {
        rover.step(1 / 60, { drive, boost: false, brake: false, lift: 0 }, 0, 19);
        visitor.pose('greeting', i / 60);
        const pan = lens(rover) - framed(rover, rover.x);
        const flat = { left: rover.x - (0.46 * w) / z, base: 0.72 * h + lens(rover) * z, z };
        const view = deep ? camera(rover, flat.left, flat.base, z, w, h) : flat;
        const uniforms = scenery(view.left, view.base, view.z, 100 + i / 60, deep),
          { uStag, uShow } = uniforms;
        // The exact picture of the ground takes long, so not in every frame.
        if (i % 40 === 0) {
          const top = deep
            ? camera(rover, flat.left, flat.base, z, w, h).top
            : (column: number) => flat.base - rover.surface(flat.left + column / z) * z;
          onTheGround(top, w, h, uniforms);
        }
        const now = [uStag[1] * h + pan * z, uShow[1] * h + pan * z];
        if (last && i > 60)
          for (const k of [0, 1]) {
            most = Math.max(most, Math.abs(now[k] - last[k]));
            sum += Math.abs(now[k] - last[k]) / 30;
          }
        last = now;
      }
      expect(most).toBeLessThan(5.5);
      expect(sum).toBeLessThan(60);
    }
});

test('neither of them jumps when you brake and the camera swings back', () => {
  const w = 3840,
    h = 1080;
  for (const [at, way, stop, boost] of [
    [7138, 1, 20, false],
    [7997, -1, 23.99, false],
    [3533, -1, 19.27, false],
    [10631, -1, 21.87, false],
    [6432, -1, 26.73, true],
  ] as const)
    for (const wide of [0.75, 1]) {
      const { rover, visitor, scenery } = stage(w, h);
      rover.relocate(at);
      rover.direction = way;
      let downhill = 0,
        last: number[] | undefined;
      for (let i = 0; i < (stop + 1.5) * 60; i++) {
        const t = i / 60,
          go = t < stop;
        rover.step(1 / 60, { drive: go ? way : 0, boost: boost && go, brake: !go, lift: 0 }, 0, 19);
        // As in vista.ts: the camera looks ahead and stands further off while you drive.
        const speed = Math.min(1, Math.abs(rover.speed) / 300),
          hill = hillside(rover);
        const ahead = (far: number) => hill - terrain(rover.world, rover.x + rover.lookAhead * far);
        downhill += (ease((ahead(460) - 48) / 110) * speed - downhill) * (1 - Math.exp(-2 / 60));
        if (t < stop - 0.5) continue;
        const z = (h / 640) * wide * (1 - 0.095 * speed - 0.23 * downhill),
          left = rover.x - (w * (0.46 - rover.lookAhead * (0.104 + 0.024 * speed))) / z;
        const sway =
          rover.impact * 2 -
          Math.min(34, Math.max(0, rover.y - hill - 26)) * 0.14 -
          anticipation(rover.world, rover.x) * speed * 0.19 * ahead(154);
        const view = camera(rover, left, 0.72 * h + (lens(rover) + sway) * z, z, w, h);
        visitor.pose('descent', t);
        const { uStag, uShow } = scenery(view.left, view.base, view.z, 100 + t, true);
        const pan = (lens(rover) + sway - framed(rover, rover.x)) * z;
        const now = [uStag[1] * h + pan, uShow[1] * h + pan];
        if (last) for (const k of [0, 1]) expect(Math.abs(now[k] - last[k])).toBeLessThan(0.0115 * h);
        last = now;
      }
    }
});

test('the ground under both of them moves only a few pixels at a time, on any slope', () => {
  for (const at of [500, 800, 1500, 2200, 3100, 4700, 6400]) {
    const { rover, show } = stage();
    rover.x = at;
    let last: number[] | undefined;
    for (let i = 0; i < 39 * 30; i++) {
      const { uStag, uShow } = show('descent', i / 30, 100 + i / 30).uniforms;
      const now = [uStag[1] * 720, uShow[1] * 720];
      if (last) for (const k of [0, 1]) expect(Math.abs(now[k] - last[k])).toBeLessThan(4);
      last = i ? now : undefined;
    }
  }
});

test('the last tone is heard where its light runs', () => {
  for (const way of [1, -1]) {
    const { rover, show } = stage();
    rover.direction = way;
    const early = show('descent', 33.4, 100).aura.x - 0.5,
      late = show('descent', 37, 100).aura.x - 0.5;
    expect(way * early).toBeLessThan(0);
    expect(way * late).toBeGreaterThan(0.1);
  }
});

test('neither of them ever walks backwards, also when you turn', () => {
  for (const [w, h] of screens)
    for (const way of [1, -1]) {
      const { rover, show } = stage(w, h);
      rover.direction = way;
      let x = -Infinity,
        small = -Infinity;
      for (let age = 2.4; age < 39; age += 0.05) {
        if (age > 14) rover.direction = -way;
        const { uStag, uYoung } = show('descent', age, 100, 19, 0.45 + 0.2 * Math.sin(age * 1.7)).uniforms;
        expect(way * uStag[0]).toBeGreaterThanOrEqual(x - 1e-9);
        expect(way * uYoung[0]).toBeGreaterThanOrEqual(small - 1e-9);
        x = way * uStag[0];
        small = way * uYoung[0];
      }
    }
});

test('the voice of a child has a child, that stands close when it sings', () => {
  for (const [w, h] of screens) {
    const { show } = stage(w, h);
    expect(show('descent', bows, 100).uniforms.uYoung[2]).toBe(0);
    const { uStag, uYoung } = show('descent', answers + 1, 100).uniforms;
    expect(uYoung[2]).toBe(1);
    expect(uYoung[1]).toBeLessThan(0.55 * uStag[2]);
    expect(Math.abs(uYoung[0] - uStag[0])).toBeLessThan(0.2 * uStag[2]);
    // It holds up its head to sing.
    expect(uYoung[3]).toBe(1);
  }
});

test('later both cross the picture far away', () => {
  for (const [w, h] of screens) {
    const { show } = stage(w, h);
    for (let age = 3; age < 14; age++) {
      const { uStag, uYoung } = show('greeting', age, 100).uniforms;
      expect(Math.abs(uStag[0]) + 0.6 * uStag[2]).toBeLessThan((0.5 * w) / h);
      expect(Math.abs(uYoung[0]) + uYoung[1]).toBeLessThan((0.5 * w) / h);
      expect(uStag[2]).toBeLessThan(0.11);
    }
  }
});

test('nothing jumps, and every number stays finite', () => {
  for (const [w, h] of screens) {
    const { show } = stage(w, h);
    for (const kind of kinds) {
      let last: number[] | undefined,
        from = NaN;
      for (let i = 0; i < tempo[kind] * 30; i++) {
        const { uniforms, aura } = show(kind, i / 30, 100 + i / 30);
        // Song and animals follow its light.
        if (aura.power > 0.03 && from >= 0) expect(Math.abs(aura.x - from)).toBeLessThan(0.05);
        from = aura.power > 0.03 ? aura.x : NaN;
        for (const value of Object.values(uniforms)) expect([value].flat().every(Number.isFinite)).toBe(true);
        const all = [uniforms.uStag, uniforms.uHead, uniforms.uGlow, uniforms.uMood[0], uniforms.uMood[1]].flat();
        for (const leg of legs) all.push(...uniforms[leg]);
        if (last) for (let k = 0; k < all.length; k++) expect(Math.abs(all[k] - last[k])).toBeLessThan(0.1);
        last = i ? all : undefined;
      }
    }
  }
});

test('Still holds one picture of each appearance and only fades it', () => {
  for (const kind of kinds) {
    const { show, rover, sight } = stage();
    const early = show(kind, 1, 0);
    rover.x += 1960;
    rover.direction = -1;
    sight.zoom = 0.75;
    const late = show(kind, tempo[kind] / 2, 0, 19, 0.6);
    expect(early.uniforms.uShow[0]).toBeLessThan(late.uniforms.uShow[0]);
    for (const name of ['uMood', 'uStag', 'uHead', 'uGlow', 'uYoung', ...legs])
      expect(late.uniforms[name]).toEqual(early.uniforms[name]);
    expect(late.spot).toEqual(early.spot);
  }
});

test('every appearance starts and ends without a trace', () => {
  const { show } = stage();
  for (const kind of kinds)
    for (const age of [0.05, tempo[kind] - 0.02]) {
      const { uniforms, aura } = show(kind, age, 100);
      expect(uniforms.uMood[0] + uniforms.uMood[1] + uniforms.uGlow[3]).toBeLessThan(0.02);
      expect(aura.power).toBeLessThan(0.02);
    }
  expect(show('descent', answers, 100).glows).toBe(true);
  const gone = show(undefined, 0, 101);
  expect(gone.visible || gone.glows).toBe(false);
  expect(gone.aura.power).toBe(0);
});
