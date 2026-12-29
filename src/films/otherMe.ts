import type { FilmCue } from '../systems/audio/FilmSound';
import * as THREE from 'three';
import { MODEL_BUILDERS } from '../shipyard';
import { createSeededRandom } from '../utils/seededRandom';
import { elaraFlyer, UNIT, type Film, type FilmOptions } from './cast';
import { filmHull, flare, GLOW } from './hulls';
import { illustration } from './illustration';
import { createSea, mirrored } from './sea';
import { CHASE, createSet, V } from './set';
import { mix, smooth } from './stage';
import { createWindows } from './windows';

const CUES: readonly FilmCue[] = [
  { at: 2.94, hush: 1.2 },
  { at: 3.1, swell: 0.7 },
  { at: 3.5, swell: 0.5 },
  { at: 3.86, swell: 0.6 },
  { at: 8.36, pass: [-0.5, 0.2], seconds: 2.8, size: 0.35 },
  { at: 8.62, pass: [0.5, 0.1], seconds: 2.8, size: 0.35 },
  // She stays with her convoy.
  { at: 10.05, pass: [0.3, 0.9], seconds: 3.4, size: 0.4 },
];

const LINES = 11;
/** The one window somebody hums behind. */
const SILL = 6;
/** Where the wall of windows stands, out of sight of the sea. */
const WALL = 400;

/** Two suns, one sea, and the same voice on two ships. They fly as reflections until one of them moves first. */
export async function createOtherMe(canvas: HTMLCanvasElement, options: FilmOptions): Promise<Film> {
  const children = await illustration('lookouts');
  const set = createSet(canvas, options, {
    sun: V(-0.12, 0.3, -0.95).normalize(),
    dust: [0.16, 0.06, 0.16],
    vein: [0.12, 0.16, 0.32],
    disc: [1, 0.76, 0.6],
    warm: [1, 0.72, 0.56],
    limb: [1.1, 0.46, 0.5],
    below: [0.6, 0.22, 0.34],
    key: '#ffd2a8',
    fill: ['#8a78d8', '#e0607a'],
  });
  const { stage, near, far, sky, key, bounce, lamp, day, shine, pilot, director } = set;
  const { look } = director;
  const { ship } = pilot;
  const sea = createSea(stage.renderer);
  const elara = elaraFlyer();
  const her = elara.ship;
  const under = [mirrored(ship), mirrored(her)];
  far.add(sea.far);
  near.add(sea.film, her, ...under.map(({ copy }) => copy));

  const wall = createWindows(stage.renderer, children);
  wall.root.position.y = WALL;
  const warmth = new THREE.PointLight('#ff9d4a', 5, 9, 1.5);
  warmth.position.set(0, 0, 1.6);
  wall.root.add(warmth);
  near.add(wall.root);

  // Her convoy: everyone who waited here.
  const convoy = new THREE.Group();
  const hull = MODEL_BUILDERS.transit(0);
  hull.rotation.set(0, 0, 0);
  const first = filmHull(hull, UNIT * 2.6, 3);
  for (let i = 0; i < 7; i++) {
    const vessel = i ? first.clone() : first;
    const side = i % 2 ? 1 : -1;
    vessel.position.set(side * (6 + i * 1.7), 0.4 + (i % 3) * 0.8, -12 - i * 7);
    vessel.rotation.z = side * 0.05;
    const lantern = flare('#ffd59a');
    lantern.uniforms.size.value = 3;
    lantern.uniforms.streak.value = 0.4;
    lantern.mesh.position.copy(vessel.position).add(V(0, 0.9, 1.5));
    convoy.add(vessel, lantern.mesh);
  }
  far.add(convoy);

  /** Kestrel's lamp, seen from the far end of the sea. Later the copy she sent through the storm. */
  const spark = flare('#8affe0');
  near.add(spark.mesh);
  const random = createSeededRandom('between the flashes');
  const boltLight = { power: { value: 0 } };
  const bolts = Array.from({ length: 4 }, (_, i) => {
    let x = (i - 1.5) * 46;
    const points = Array.from({ length: 11 }, (_, k) => V((x += (random() - 0.5) * 15), 74 - k * 7.6, -150 - i * 12));
    const bolt = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.02), 90, 0.34, 5),
      new THREE.ShaderMaterial({
        ...GLOW,
        uniforms: boltLight,
        vertexShader: 'void main(){ gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: 'uniform float power; void main(){ gl_FragColor=vec4(vec3(.8,.88,1.)*9.*power,0.); }',
      })
    );
    far.add(bolt);
    return bolt;
  });

  // What they say to each other, as light between two cabins.
  const words = [0, 1, 2, 3].map((i) => {
    const word = flare(i % 2 ? '#ffc27a' : '#7ddcff');
    word.uniforms.size.value = 0.75;
    word.uniforms.streak.value = 0.25;
    near.add(word.mesh);
    return word;
  });

  const at = V(0, 0, 0),
    from = V(0, 0, 0);
  /** Both ships on one line of symmetry: the same height, the same bank, opposite sides. */
  function pair(apart: number, clock: number) {
    const bob = 0.05 * Math.sin(clock * 0.9),
      bank = 0.1 * Math.sin(clock * 0.7);
    ship.position.set(-apart, bob, 0);
    her.position.set(apart, bob, 0);
    ship.rotation.set(0, 0, bank);
    her.rotation.set(0, 0, -bank);
  }

  const film = await set.film(LINES, CUES, (cut, u, clock) => {
    const e = smooth(-0.1, 1.1, u);
    const { uniforms } = sea;
    const indoors = cut === 1 || cut === 4;
    sea.far.visible = true;
    sea.far.position.y = 0;
    sea.film.visible = !indoors;
    uniforms.clock.value = clock;
    uniforms.run.value = clock * 5;
    uniforms.night.value = uniforms.flash.value = uniforms.space.value = 0;
    uniforms.wake.value.set(0, 0, 0);
    wall.root.visible = indoors;
    wall.uniforms.clock.value = clock;
    wall.uniforms.hum.value = 0;
    wall.uniforms.sill.value = -1;
    convoy.visible = cut === 9;
    spark.mesh.visible = cut === 0 || cut === 3;
    for (const bolt of bolts) bolt.visible = false;
    for (const { mesh } of words) mesh.visible = cut === 5;
    ship.visible = !indoors;
    her.visible = !indoors && cut > 0;
    her.position.set(0, 0, 0);
    her.rotation.set(0, 0, 0);
    elara.thrust(0.5, clock);
    elara.cabin.emissiveIntensity = 0.7 + 0.06 * Math.sin(clock * 2.1);
    elara.bridge.uniforms.power.value = 0.7;
    key.intensity = 4.2;
    bounce.intensity = 1.1;
    day.intensity = 3.4;
    shine.intensity = 1.1;

    if (cut === 0) {
      // There, between the two suns.
      uniforms.wake.value.set(-0.7, 1, 0.8);
      ship.position.set(-0.7, 0.03 * Math.sin(clock), 0);
      ship.rotation.set(0, -0.03, 0.05 * Math.sin(clock * 0.6));
      const come = smooth(0.12, 1.05, u);
      spark.mesh.position.set(mix(6.4, 3.4, come), mix(5, 1.6, come), mix(-190, -58, come));
      spark.uniforms.size.value = mix(16, 11, come);
      spark.uniforms.power.value = smooth(0.12, 0.3, u) * (0.6 + 0.4 * Math.max(0, Math.sin(clock * 3.1)));
      look(
        from.set(mix(1.1, 0.5, e), mix(-0.55, 0.05, e), mix(5.6, 4, e)),
        at.set(mix(0.2, 0.35, e), mix(0.35, 0.5, e), -9),
        set.wide ? 46 : 42,
        clock,
        0.004
      );
    } else if (cut === 1) {
      // Every window has its own idea of what you look like.
      look(
        from.set(mix(-5.6, 2.6, e), WALL + mix(1.1, -0.1, e), mix(3.4, 5.4, e)),
        at.set(mix(-3.4, 1.6, e), WALL + mix(0.5, -0.05, e), 0),
        set.wide ? 42 : 40,
        clock,
        0.004
      );
      key.intensity = 1.5;
      bounce.intensity = 0.5;
      near.environmentIntensity = 0.5;
    } else if (cut === 2) {
      // The same machine, twice. Neither can say which is the reflection.
      const close = mix(3.3, 2.1, e);
      const bob = 0.05 * Math.sin(clock * 0.9);
      ship.position.set(-close, bob, 0);
      ship.rotation.set(0, -Math.PI / 2, 0);
      her.position.set(close, bob, 0);
      her.rotation.set(0, Math.PI / 2, 0);
      pilot.thrust(0.1, clock);
      elara.thrust(0.1, clock);
      uniforms.run.value = clock * 0.3;
      lamp.color.set('#ffe0c0');
      lamp.position.set(0, 1.4, 3);
      lamp.intensity = 7;
      look(from.set(0, mix(0.3, -0.1, e), mix(7.2, 5.2, e)), at.set(0, mix(-0.4, -0.45, e), 0), 44, clock, 0.003);
    } else if (cut === 3) {
      // Between one flash and the next there is just enough dark to cross.
      uniforms.night.value = 1;
      const beats = [0.1, 0.3, 0.5, 0.68, 0.86];
      const lit = beats.reduce((sum, when) => sum + (u > when ? Math.exp((when - u) * 46) : 0), 0);
      const last = beats.filter((when) => u > when).length;
      uniforms.flash.value = lit * 1.3;
      boltLight.power.value = lit;
      const bolt = bolts[(last * 3) % bolts.length]!;
      bolt.visible = last > 0;
      // It only ever moves while it is dark.
      const step = last ? smooth(beats[last - 1]! + 0.05, (beats[last] ?? 1.06) - 0.01, u) : 0;
      const hop = (last - 1 + step) / beats.length;
      spark.mesh.position.set(
        mix(1.2, -7, hop) + Math.sin(hop * 11) * 2.2,
        0.5 + Math.sin(hop * 8) * 0.9,
        mix(-2.6, -46, hop)
      );
      spark.uniforms.size.value = 5.5;
      spark.uniforms.power.value = u < beats[0]! ? 0.5 * smooth(0, 0.08, u) : 0.9 - 0.5 * lit;
      ship.visible = false;
      her.position.set(1.3, 0, 0);
      her.rotation.set(0.02, 0.1, -0.05);
      elara.thrust(0.05, clock);
      key.intensity = 0.05 + 2.6 * lit;
      bounce.intensity = 0.1 + 0.5 * lit;
      near.environmentIntensity = 0.1 + 0.2 * lit;
      lamp.color.set('#8affe0');
      lamp.position.copy(spark.mesh.position).add(at.set(0, 0.3, 1));
      lamp.intensity = 7;
      uniforms.run.value = 0;
      look(from.set(mix(2.9, 2.2, e), mix(0.9, 0.6, e), mix(4.3, 3.6, e)), at.set(-0.6, 0.5, -9), 48, clock, 0.006);
    } else if (cut === 4) {
      // She still hums when they can't sleep.
      const { x, y } = wall.seats[SILL]!;
      wall.uniforms.hum.value = smooth(0.05, 0.3, u);
      wall.uniforms.sill.value = SILL;
      key.intensity = 0.5;
      bounce.intensity = 0.22;
      near.environmentIntensity = 0.25;
      look(
        from.set(x + mix(1.5, 0.5, e), WALL + y + mix(0.5, 0.12, e), mix(4.2, 2.9, e)),
        at.set(x + mix(0.25, 0, e), WALL + y - 0.21 * e, 0),
        40,
        clock,
        0.004
      );
    } else if (cut === 5) {
      // I recognise my own voice. Who's the pilot?
      ship.position.set(0, 0, 0);
      ship.rotation.set(0, -0.36, 0.04 * Math.sin(clock * 0.8));
      her.position.set(2.7, 0.35, -5.4);
      her.rotation.set(0, 2.76, 0.06 * Math.sin(clock * 0.7));
      pilot.thrust(0.12, clock);
      elara.thrust(0.12, clock);
      uniforms.run.value = clock * 0.6;
      words.forEach(({ mesh, uniforms: word }, i) => {
        const way = (clock * 0.42 + i * 0.25) % 1;
        const go = i % 2 ? way : 1 - way;
        mesh.position.set(mix(2.65, 0.08, go), mix(0.68, 0.3, go) + Math.sin(go * Math.PI) * 0.5, mix(-5, -0.6, go));
        word.power.value = 0.75 * Math.sin(Math.PI * way);
      });
      look(from.set(mix(-1.6, -1.2, e), mix(0.75, 0.6, e), mix(2.7, 2.3, e)), at.set(1.1, 0.15, -3), 44, clock, 0.005);
    } else if (cut === 6) {
      // Port to starboard, hull to water: four of the same ship.
      pair(1.75, clock);
      uniforms.wake.value.set(0, 1.2, 1);
      uniforms.run.value = clock * 9;
      look(from.set(0, mix(0.9, 0.2, e), mix(7.4, 5.2, e)), at.set(0, mix(-0.3, -0.35, e), -2), 46, clock, 0.002);
    } else if (cut === 7) {
      // What did you tell her?
      pair(1.5, clock);
      uniforms.run.value = clock * 9;
      elara.cabin.emissiveIntensity = 1 + 0.2 * Math.sin(clock * 3);
      look(
        from.set(mix(3.1, 2.7, e), mix(0.62, 0.5, e), mix(-2.7, -2.3, e)),
        at.set(mix(0.9, 0.7, e), 0.05, mix(0.1, 0.2, e)),
        40,
        clock,
        0.005
      );
    } else if (cut === 8) {
      // Then one of them moves first.
      pair(1.75, clock);
      uniforms.run.value = clock * 9;
      const lead = smooth(0.34, 0.74, u),
        follow = smooth(0.62, 1, u);
      ship.position.y += lead * 2.1;
      ship.position.x += lead * 0.9;
      ship.position.z -= lead * 2.6;
      ship.rotation.z -= Math.sin(Math.PI * lead) * 1.05;
      ship.rotation.x += Math.sin(Math.PI * lead) * 0.34;
      her.position.y += follow * 1.1;
      her.position.z -= follow * 1.4;
      her.rotation.z += Math.sin(Math.PI * follow) * 0.7;
      her.rotation.x += Math.sin(Math.PI * follow) * 0.24;
      pilot.thrust(0.5 + 0.5 * lead, clock);
      elara.thrust(0.5 + 0.4 * follow, clock);
      uniforms.wake.value.set(0, 1.2 * (1 - lead), 1);
      look(
        from.set(mix(0, -0.5, lead), mix(0.05, -0.4, e), mix(5.6, 6, e)),
        at.set(0, mix(-0.05, 1, lead), -4),
        mix(46, 52, e),
        clock,
        0.003
      );
    } else if (cut === 9) {
      // Someone who would come all this way for strangers.
      pair(1.9, clock);
      ship.position.y += 1.6;
      her.position.y += 1.3;
      uniforms.run.value = clock * 6;
      look(
        from.set(mix(-5.6, -2.2, e), mix(4.6, 6.4, e), mix(9, 12.5, e)),
        at.set(mix(0.6, 0, e), mix(0.7, 0.2, e), -14),
        set.wide ? 48 : 44,
        clock,
        0.002
      );
    } else {
      // Up, out of the dusk. She stays with her convoy until the light is gone.
      const settle = options.still ? smooth(0.6, 1, u) : smooth(0.42, 0.985, u);
      const climb = smooth(-0.1, 0.72, u);
      sea.far.position.y = -160 * climb ** 2;
      sea.film.visible = false;
      uniforms.space.value = smooth(0.12, 0.62, u);
      uniforms.run.value = clock * 9;
      sky.uniforms.stars.value = smooth(0.2, 0.7, u);
      const fall = smooth(0.02, 0.66, u);
      her.visible = fall < 1;
      her.position.set(mix(1.9, 6, fall), mix(0.1, -5, fall), mix(-0.6, 7, fall));
      her.rotation.set(-0.2 * fall, -0.5 * fall, -0.8 * Math.sin(Math.PI * fall));
      ship.rotation.set(0.3 * Math.sin(Math.PI * smooth(0, 0.7, u)), 0, 0.12 * Math.sin(Math.PI * smooth(0, 0.6, u)));
      pilot.thrust(mix(0.7, 0.95, u), clock);
      look(
        from.set(mix(-1.6, 0, settle), mix(0.5, 1.7, u), mix(4.4, 4.6, u)),
        at.set(mix(0.4, 0, settle), mix(0.4, 0, settle), mix(-2, 0, settle)),
        44,
        clock,
        0.004 * (1 - settle)
      );
      director.settle(settle, options.landing(), CHASE);
    }
    // The sky of space would shine through the dusk otherwise.
    sky.mesh.visible = uniforms.space.value > 0;
    for (const twin of under) {
      twin.update();
      if (indoors || cut === 10) twin.copy.visible = false;
    }
  });
  const { dispose } = film;
  return {
    ...film,
    dispose() {
      sea.dispose();
      children.dispose();
      wall.dispose();
      dispose();
    },
  };
}
