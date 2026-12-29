import type { FilmCue } from '../systems/audio/FilmSound';
import * as THREE from 'three';
import type { Film, FilmOptions } from './cast';
import { flare, GLOW } from './hulls';
import { illustration } from './illustration';
import { CONTACT, createPane } from './pane';
import { createRelay } from './relay';
import { CHASE, createSet, V } from './set';
import { mix, smooth } from './stage';
import { createStorm } from './storm';

const CUES: readonly FilmCue[] = [
  { at: 0.94, hush: 1.1 },
  { at: 1.03, swell: 0.55 },
  { at: 2.26, hush: 1.55 },
  { at: 2 + CONTACT, effect: 'glove' },
  // Cabin by cabin, the low note takes hold of the ice.
  { at: 3.4, swell: 0.7 },
  { at: 3.93, hush: 1.4 },
  { at: 4.02, swell: 1 },
  { at: 5.04, pass: [0.5, -0.1], seconds: 3.4, size: 0.4 },
];

const LINES = 6;
const DAYS = 5;
const SIGNAL = new THREE.Color(1, 0.56, 0.22);

/** Three flashes, a pause, three more. `u` is the share of the shot. */
const flashes = (u: number) =>
  [0.1, 0.19, 0.28, 0.58, 0.67, 0.76].reduce((sum, at) => {
    const age = u - at;
    return sum + (age < 0 ? 0 : smooth(0, 0.012, age) * Math.exp(-age * 34));
  }, 0);

/** A ship nobody has heard from in three hundred years, frozen in the eye of a storm. Its lights answer first. */
export async function createTransmission(canvas: HTMLCanvasElement, options: FilmOptions): Promise<Film> {
  const [glove, reflection] = await Promise.all([illustration('gauntlet'), illustration('pilot')]);
  const sun = V(-0.7, 0.24, -0.5).normalize();
  const set = createSet(canvas, options, {
    sun,
    dust: [0.03, 0.1, 0.17],
    vein: [0.05, 0.24, 0.34],
    disc: [0.8, 0.95, 1],
    warm: [0.72, 0.92, 1],
    limb: [0.2, 0.5, 0.62],
    below: [0.03, 0.11, 0.18],
    key: '#d6efff',
    fill: ['#4f93b8', '#123a55'],
  });
  const { stage, near, far, sky, key, bounce, lamp, pilot, director } = set;
  const { look } = director;
  const { ship } = pilot;

  const storm = createStorm(stage, sun);
  const moon = new THREE.Color(0.98, 1.22, 1.5);
  storm.uniforms.clear.value = 0.2;
  storm.uniforms.sea.value.setRGB(0.004, 0.034, 0.05);

  const relay = createRelay();
  const pane = createPane(glove, reflection);
  const spark = flare(SIGNAL);
  near.add(relay.root, spark.mesh, pane.mesh);

  // One ring for every day of weather the ice held back.
  const days = Array.from({ length: DAYS }, () => {
    const uniforms = { power: { value: 0 } };
    const mesh = new THREE.Mesh(
      new THREE.TorusGeometry(1, 0.006, 6, 160).rotateX(Math.PI / 2),
      new THREE.ShaderMaterial({
        uniforms,
        ...GLOW,
        vertexShader: 'void main(){ gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: 'uniform float power; void main(){ gl_FragColor=vec4(vec3(1.,.62,.28)*power*3.2,0.); }',
      })
    );
    far.add(mesh);
    return { mesh, uniforms };
  });

  const at = V(0, 0, 0),
    from = V(0, 0, 0);
  /** Where the relay hangs in the eye. */
  const berth = V(0, 9, 0);

  function strike(slot: number, x: number, y: number, z: number, reach: number, power: number) {
    storm.lamps[slot].set(x, y, z, reach);
    storm.lampColours[slot].copy(SIGNAL).multiplyScalar(power);
  }

  const film = await set.film(
    LINES,
    CUES,
    (cut, u, clock) => {
      const e = smooth(-0.1, 1.1, u);
      relay.root.visible = cut !== 0;
      relay.root.position.copy(berth);
      relay.root.rotation.set(0.05, cut === 3 ? 0.5 : 0.95, 0.16 + 0.015 * Math.sin(clock * 0.5));
      relay.thaw(0, 0, clock);
      relay.light(0, 0);
      relay.burn(0, clock);
      pane.mesh.visible = cut === 2;
      spark.mesh.visible = cut === 0;
      storm.uniforms.eye.value = 50;
      storm.gust = cut === 4 && !options.still ? 0.7 * smooth(0, 0.29, u) * (1 - smooth(0.6, 0.95, u)) : 0;
      // Night under the wall. The ice takes the dark with it when it goes.
      const night = [0.8, 0.2, 0.26, 0.24, mix(0.26, 0.75, e), 0.9][cut];
      storm.uniforms.sunColour.value.copy(moon).multiplyScalar(night);
      storm.uniforms.shade.value.setRGB(0.012, 0.066, 0.115).multiplyScalar(mix(0.4, 1, night));
      storm.uniforms.haze.value.setRGB(0.04, 0.13, 0.2).multiplyScalar(mix(0.35, 1, night));
      storm.uniforms.core.value.copy(SIGNAL).multiplyScalar(0);
      for (const { mesh } of days) mesh.visible = cut === 4;
      // Now and then the storm lights itself from inside, far from the eye.
      strike(0, 0, 0, 0, 30, 0);
      strike(1, 0, 0, 0, 30, 0);
      for (const [i, [x, z, period, offset]] of (
        [
          [-90, -40, 3.7, 0.1],
          [70, -95, 5.1, 0.6],
        ] as const
      ).entries()) {
        const beat = (clock / period + offset) % 1;
        const turn = Math.floor(clock / period + offset) * 2.4;
        storm.lamps[i + 2].set(x + Math.cos(turn) * 30, 9, z + Math.sin(turn) * 30, 30);
        storm.lampColours[i + 2]
          .setRGB(1.3, 2.1, 3.4)
          .multiplyScalar(2.6 * smooth(0, 0.02, beat) * Math.exp(-beat * 14));
      }
      lamp.color.copy(SIGNAL);

      if (cut === 0) {
        // The storm turns under the camera. The eye does not.
        const a = mix(0.25, 0.75, u);
        const range = mix(150, 112, e);
        spark.mesh.position.set(0, 7, 0);
        spark.uniforms.size.value = 26;
        spark.uniforms.power.value = 0.16 + 0.1 * Math.sin(clock * 2.1);
        from.set(Math.sin(a) * range, mix(150, 104, e), Math.cos(a) * range);
        look(from, at.set(0, mix(2, 8, e), 0), set.wide ? 46 : 40, clock, 0.0006);
        // Small, and between us and the eye.
        ship.position.copy(from).lerp(at, 0.12);
        ship.position.x += mix(4.5, 0.5, u) * Math.cos(a);
        ship.position.z -= mix(4.5, 0.5, u) * Math.sin(a);
        ship.position.y -= 3.2;
        ship.rotation.set(-0.28, a, 0.12 + 0.05 * Math.sin(clock * 0.7));
      } else if (cut === 1) {
        // A dark shape in the ice. Then it speaks.
        const flash = flashes(u);
        relay.light(flash, 0);
        strike(0, 0, 12, 0, 40, 1.5 * flash);
        storm.uniforms.core.value.copy(SIGNAL).multiplyScalar(0.55 * flash);
        lamp.position.set(-2, 12, 5);
        lamp.intensity = 40 * flash;
        key.intensity = 0.8;
        bounce.intensity = 0.2;
        near.environmentIntensity = 0.24;
        const aside = set.wide ? 0 : 1.7;
        ship.position.set(aside + mix(-1.1, -0.7, e), mix(11.2, 10.7, e), mix(23, 18.5, e));
        ship.rotation.set(-0.05, -0.1, 0.08 * Math.sin(clock * 0.6));
        pilot.thrust(0.3, clock);
        look(
          from.set(mix(2.6, 2.1, e), mix(12.4, 11.6, e), mix(28.4, 23.4, e)),
          at.set(0, mix(9.6, 9.4, e), 0),
          set.wide ? 42 : 46,
          clock,
          0.0015
        );
      } else if (cut === 2) {
        // From the pilot's own seat: frost on the glass, a hand, and through it the light.
        stage.focus.value = 1.2 * (1 - smooth(0.55, 0.88, u));
        ship.visible = false;
        const voice = 0.42 + 0.58 * Math.max(0, Math.sin(clock * 8.3) * Math.sin(clock * 4.9 + 1));
        relay.light(0.5 * voice, 0);
        strike(0, 0, 12, 0, 40, 0.5 * voice);
        key.intensity = 1.6;
        bounce.intensity = 0.5;
        near.environmentIntensity = 0.5;
        lamp.position.set(1, 13, 5);
        lamp.intensity = 14 * voice;
        pane.uniforms.aspect.value = stage.width / stage.height;
        pane.uniforms.beat.value = options.still ? 0.8 : u;
        pane.uniforms.voice.value = voice;
        pane.uniforms.clock.value = clock;
        look(
          from.set(mix(3.2, 2.2, e), mix(11, 10.6, e), mix(17, 14.4, e)),
          at.set(0, 9.7, 0),
          set.wide ? 46 : 54,
          clock,
          0.003
        );
      } else if (cut === 3) {
        // Cabin by cabin, stern to bow. The low note takes hold of the ice.
        const wake = smooth(0.02, 0.62, u);
        const burn = smooth(0.42, 0.85, u);
        relay.light(0, wake);
        relay.burn(burn * (0.7 + 0.06 * Math.sin(clock * 30)), clock);
        relay.thaw(0.05 * smooth(0.55, 1, u), 0.25 + 0.75 * burn, clock);
        relay.root.position.x += 0.012 * burn * Math.sin(clock * 47);
        key.intensity = 2;
        bounce.intensity = 0.45;
        near.environmentIntensity = 0.55;
        const run = mix(6, -5, wake);
        lamp.position.set(3.4, 9.6, 0).add(at.set(Math.sin(0.5) * run, 0, Math.cos(0.5) * run));
        lamp.intensity = 2.6 * smooth(0, 0.1, u);
        strike(0, 4, 8, 8, 34, 0.8 * burn);
        ship.visible = false;
        look(
          from.set(mix(7.4, 3.2, e), mix(10.4, 10.2, e), mix(3.8, -7.8, e)),
          at.set(mix(1.2, -1.4, e), mix(9.1, 9.5, e), mix(2.4, -2.2, e)),
          set.wide ? 44 : 52,
          clock,
          0.004
        );
      } else if (cut === 4) {
        // The ice lets go, and five days of weather rise out of the eye.
        const thaw = smooth(-0.08, 0.7, u);
        relay.light(0.35 * Math.exp(-u * 9), 1);
        relay.burn(0.8, clock);
        relay.thaw(thaw, 0, clock);
        key.intensity = 2.8;
        lamp.position.set(0, 13, 1);
        lamp.intensity = 14 + 30 * Math.exp(-u * 12);
        let glow = 0;
        days.forEach(({ mesh, uniforms }, i) => {
          const age = (u - 0.08 - i * 0.12) / 0.46;
          const climb = Math.max(0, age);
          mesh.position.set(0, 12 + 46 * climb ** 1.25, 0);
          mesh.scale.setScalar(1 + 27 * smooth(0, 0.42, climb) + 60 * Math.max(0, climb - 0.3));
          uniforms.power.value = smooth(0, 0.08, age) * (1 - smooth(0.8, 1.5, age));
          mesh.visible = uniforms.power.value > 0;
          if (age > 0) glow = Math.max(glow, Math.exp(-(((climb - 0.2) / 0.2) ** 2)));
        });
        strike(0, 0, 16, 0, 46, 0.5 + 1.1 * glow);
        storm.uniforms.core.value.copy(SIGNAL).multiplyScalar(0.22);
        ship.position.set(mix(-3.4, -4.6, e), mix(12.4, 13.4, e), mix(13, 11, e));
        ship.rotation.set(0.1, -0.35, 0.16);
        look(
          from.set(mix(-1.5, 5, e), mix(12.6, 15, e), mix(20, 30, e)),
          at.set(0, mix(10.5, 21, e), 0),
          set.wide ? mix(42, 54, e) : mix(48, 60, e),
          clock,
          0.0015
        );
      } else {
        // Up past the wall, with somebody's forecast on board.
        const settle = options.still ? smooth(0.6, 1, u) : smooth(0.56, 0.985, u);
        const climb = smooth(-0.2, 0.75, u);
        const height = mix(24, 78, climb);
        // The ship stays where the game will find it, and the storm falls away underneath.
        relay.root.visible = false;
        ship.rotation.set(0.3 * (1 - settle), 0, 0.26 * Math.sin(Math.PI * 2 * smooth(0, 0.7, u)) * (1 - settle));
        pilot.thrust(mix(1, 0.6, settle), clock);
        storm.base.set(0, height, mix(34, 4, climb));
        strike(0, 0, 10, 0, 40, 0.8 * (1 - settle));
        storm.uniforms.core.value.copy(SIGNAL).multiplyScalar(0.3);
        lamp.position.set(0, -2.6, 1.4);
        lamp.intensity = 5 * (1 - settle);
        look(
          from.set(mix(1.7, 0, settle), mix(1.9, 1.7, u), mix(4.4, 4.6, u)),
          at.set(0, mix(-0.5, 0, settle), mix(-2.6, 0, settle)),
          mix(54, 42, smooth(0.4, 0.8, u)),
          clock,
          0.007 * (1 - settle)
        );
        director.settle(settle, options.landing(), CHASE);
      }
      if (cut !== 5) storm.base.set(0, 0, 0);
      key.position
        .copy(sun)
        .multiplyScalar(14)
        .add(relay.root.visible ? relay.root.position : ship.position);
      key.target.position.copy(relay.root.visible ? relay.root.position : ship.position);
      sky.uniforms.stars.value = 0.85;
      const span = relay.root.visible ? 9.5 : 1.9;
      if (key.shadow.camera.right !== span) {
        Object.assign(key.shadow.camera, { left: -span, right: span, top: span, bottom: -span });
        key.shadow.camera.updateProjectionMatrix();
        key.shadow.normalBias = span * 0.007;
        key.shadow.bias = span * -0.0007;
      }
    },
    (cut) => cut === 1 || cut === 2 || cut === 5,
    storm
  );
  const dispose = film.dispose;
  film.dispose = () => {
    glove.dispose();
    reflection.dispose();
    dispose();
  };
  return film;
}
