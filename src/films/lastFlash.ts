import type { FilmCue } from '../systems/audio/FilmSound';
import * as THREE from 'three';
import { createDirector, pilotFlyer, soundtrack, type Film, type FilmOptions } from './cast';
import { createCircuit } from './circuit';
import { createGlobe } from './globe';
import { flare } from './hulls';
import { createLighthouse } from './lighthouse';
import { createNightCity } from './nightCity';
import { createSky, reflections } from './sky';
import { createStage, mix, smooth } from './stage';

const CUES: readonly FilmCue[] = [
  // Each flash is brighter than the last.
  { at: 4.12, swell: 0.35 },
  { at: 4.4, swell: 0.5 },
  { at: 4.68, swell: 0.7 },
  { at: 5.14, swell: 0.8 },
  // The engines stop, and so does everything else.
  { at: 5.72, hush: 3 },
  { at: 6.5, swell: 0.6 },
  { at: 7.02, pass: [-0.6, 0], seconds: 3, size: 0.4 },
];

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const CHASE = Math.PI / 2 - 1.11;
const LINES = 8;
/** Seconds between two flashes of the far gate. */
const GAP = 2.6;

/** ECHO reads the gaps between a lighthouse's flashes, and finds the pilot's own ship in the last one. */
export async function createLastFlash(canvas: HTMLCanvasElement, options: FilmOptions): Promise<Film> {
  const stage = createStage(canvas);
  stage.resize(canvas.clientWidth || 1280, canvas.clientHeight || 720, devicePixelRatio);
  const { camera, near, far, renderer, flash } = stage;
  const sun = V(0.56, 0.42, -0.5).normalize();
  const sky = createSky(renderer, camera, sun);
  sky.uniforms.dust.value.set(0.12, 0.06, 0.2);
  sky.uniforms.vein.value.set(0.1, 0.16, 0.36);
  sky.uniforms.sunColour.value.set(0.86, 0.74, 1);
  const globe = createGlobe(renderer, 900, sun, {
    low: '#24123f',
    high: '#9a6fd8',
    cloud: '#e8d6ff',
    air: '#8f7dff',
    lamps: '#ff9ade',
  });
  globe.mesh.position.set(-190, -950, -300);
  globe.mesh.rotation.set(0.4, 0.6, -0.2);
  far.add(sky.mesh, globe.mesh);

  const violet = reflections(renderer, sun, {
    warm: new THREE.Color(0.86, 0.78, 1),
    limb: new THREE.Color(0.42, 0.34, 0.7),
    below: new THREE.Color(0.2, 0.12, 0.34),
  });
  near.environment = far.environment = violet.texture;

  const key = new THREE.DirectionalLight('#efe4ff', 4);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -1.9, right: 1.9, top: 1.9, bottom: -1.9, near: 1, far: 30 });
  key.shadow.normalBias = 0.006;
  key.shadow.bias = -0.0006;
  key.shadow.radius = 5;
  key.position.copy(sun).multiplyScalar(14);
  const bounce = new THREE.HemisphereLight('#7f74c8', '#4a2a78', 0.8);
  const lamp = new THREE.PointLight('#ffd08a', 0, 0, 1.2);
  near.add(key, key.target, bounce, lamp);
  const day = new THREE.DirectionalLight('#efe4ff', 3);
  day.position.copy(sun);
  const shine = new THREE.HemisphereLight('#5a5490', '#3a2458', 0.8);
  far.add(day, shine);

  const pilot = pilotFlyer(options);
  near.add(pilot.ship);
  /** The gate they are listening to, far off over the limb. */
  const signal = flare('#ffd38a');
  signal.uniforms.size.value = 120;
  signal.uniforms.streak.value = 1.6;
  const gate = createLighthouse();
  const answer = flare('#9fdcff');
  answer.uniforms.size.value = 46;
  const circuit = createCircuit(sun);
  const city = createNightCity();
  city.root.position.set(0, -15, 0);
  /** What the ship is seen against. */
  const last = flare('#fff0d0');
  last.uniforms.size.value = 95;
  last.uniforms.streak.value = 2.2;
  far.add(signal.mesh, gate.root, answer.mesh, circuit.root, city.root, last.mesh);

  const director = createDirector(stage);
  const { look } = director;
  const at = V(0, 0, 0),
    from = V(0, 0, 0);

  const LIT = new THREE.Color(0.045, 0.028, 0.066);
  const UNLIT = new THREE.Color(0.006, 0.008, 0.022);
  /** The glow in the haze is the city's own, and goes out with it. */
  const air = (dark: number) => city.uniforms.air.value.lerpColors(LIT, UNLIT, dark);

  function shot(t: number, clock: number) {
    const s = pilot.ship;
    const cut = Math.min(LINES - 1, Math.floor(t));
    const u = t - cut;
    const wide = stage.width / stage.height > 1;
    const forecast = cut >= 4 && cut <= 6;
    s.visible = cut !== 1 && cut !== 2;
    globe.mesh.visible = cut === 0 || cut === 7;
    signal.mesh.visible = cut === 0;
    gate.root.visible = cut === 1 || cut === 6;
    answer.mesh.visible = cut === 1;
    circuit.root.visible = cut === 2 || cut === 3;
    city.root.visible = forecast;
    last.mesh.visible = cut === 4;
    s.position.set(0, 0, 0);
    s.rotation.set(0, 0, 0);
    flash.setRGB(0, 0, 0);
    lamp.intensity = 0;
    lamp.color.set('#ffd08a');
    key.intensity = 4;
    bounce.intensity = 0.8;
    near.environmentIntensity = 0.95;
    far.environmentIntensity = 0.5;
    day.intensity = 3;
    shine.intensity = 0.8;
    sky.uniforms.stars.value = forecast ? 0.35 : 1;
    city.uniforms.flash.value = 0;
    city.uniforms.gone.value = -1;
    circuit.root.position.set(0, 0, 0);
    circuit.root.rotation.set(0, 0, 0);
    gate.root.position.set(0, 0, 0);
    gate.root.rotation.set(0, 0, 0);
    gate.root.scale.setScalar(1);
    pilot.thrust(0.55, clock);
    pilot.power(1);
    air(0);

    if (cut === 0) {
      // A light over the edge of the world: flash, gap, flash, gap.
      const e = smooth(-0.1, 1.1, u);
      const since = clock % GAP;
      const pulse = Math.exp(-since * 3.4) * smooth(0, 0.05, since);
      signal.mesh.position.set(-150, 34, -420);
      signal.uniforms.power.value = 0.12 + 1.5 * pulse;
      lamp.position.set(-3.4, 1.1, -3.6);
      lamp.intensity = 24 * pulse;
      key.intensity = 2.6;
      s.rotation.set(0.02 * Math.sin(clock * 0.7), 0.06, 0.05 * Math.sin(clock * 0.5) + 0.06);
      look(
        from.set(mix(1.9, 1.35, e), mix(0.62, 0.8, e), mix(2.6, 3.1, e)),
        at.set(mix(-0.5, -0.7, e), 0.14, -1.6),
        40,
        clock,
        0.005
      );
    } else if (cut === 1) {
      // The first gate, and the lamp somebody lit in reply.
      const e = smooth(-0.1, 1.1, u);
      gate.root.rotation.set(0, 0.42, 0);
      day.intensity = 2.2;
      answer.mesh.position.set(74, 20, -330);
      const reply = smooth(0.52, 0.6, u);
      answer.uniforms.power.value = reply * (0.55 + 0.9 * Math.exp(-(u - 0.56) * 9) + 0.12 * Math.sin(clock * 2));
      look(
        from.set(mix(-15, -7, e), mix(-7.5, -4, e), mix(23, 18.5, e)),
        at.set(mix(1, 4, e), mix(1.2, 2, e), mix(-4, -20, e)),
        wide ? 47 : 40,
        clock,
        0.003
      );
      gate.light(mix(2.2, 6.5, u) + Math.PI, 1, camera);
    } else if (cut === 2) {
      // World by world, the line closes into a circle.
      const e = smooth(-0.15, 1.1, u);
      const a = mix(-1.75, -0.35, e);
      day.intensity = 2.4;
      circuit.draw(smooth(0.02, 0.84, u) * 1.02, clock);
      look(
        from.set(Math.cos(a) * mix(33, 58, e), mix(4.5, 34, e), Math.sin(a) * mix(33, 58, e)),
        at.set(Math.cos(-1) * 24 * (1 - e), mix(0, -3, e), Math.sin(-1) * 24 * (1 - e)),
        wide ? 44 : 38,
        clock,
        0.002
      );
    } else if (cut === 3) {
      // Kestrel flies through its own map. For a moment there is a second ship beside it.
      const e = smooth(-0.1, 1.1, u);
      circuit.root.position.set(0, -2, -16);
      circuit.root.rotation.set(0.42, clock * 0.02, 0);
      circuit.draw(1.02, clock);
      key.intensity = 2.2;
      lamp.position.set(-1.2, 0.9, -3);
      lamp.intensity = 7;
      s.rotation.set(0, Math.PI + 0.3, 0.05 * Math.sin(clock * 0.6));
      look(
        from.set(mix(-0.5, 0.4, e), mix(0.5, 0.75, e), mix(3.7, 3.1, e)),
        at.set(mix(0.25, 0.1, e), 0.32, -2),
        wide ? 50 : 44,
        clock,
        0.004
      );
    } else if (cut === 4) {
      // Run it again. Each flash is brighter, and there is a ship in front of it.
      const e = smooth(-0.1, 1.1, u);
      const pulse = [0.12, 0.4, 0.68].reduce(
        (sum, when, i) => sum + (u > when ? Math.exp((when - u) * (15 - i * 3)) * (0.5 + i * 0.3) : 0),
        0
      );
      last.uniforms.power.value = 0.03 + 1.9 * pulse;
      city.uniforms.flash.value = 1.1 * pulse;
      flash.setRGB(0.05 * pulse, 0.045 * pulse, 0.04 * pulse);
      key.intensity = 0.05;
      bounce.intensity = 0.05;
      near.environmentIntensity = 0.03 + 0.08 * pulse;
      s.position.set(0, 1.4, -6);
      s.rotation.set(-0.1, 0.16, 0.12);
      pilot.thrust(0.28, clock);
      look(
        from.set(mix(-0.9, 0.2, e), mix(-1.4, -0.7, e), mix(3.6, 1.4, e)),
        at.set(0, mix(1.7, 1.55, e), -6),
        mix(40, 27, e),
        clock,
        0.004
      );
      // The ship stands between the lens and the light.
      last.mesh.position.set(0.35, 1.2, -6).sub(camera.position).normalize().multiplyScalar(170).add(camera.position);
    } else if (cut === 5) {
      // The dark comes across the city, window by window, and does not stop at the ship.
      const e = smooth(-0.1, 1.1, u);
      const gone = Math.min(1, Math.max(0, (u - 0.14) / 0.66));
      city.uniforms.gone.value = mix(-0.02, 1.02, gone);
      air(gone);
      const dead = smooth(0.72, 0.84, u);
      const stutter = dead > 0 && dead < 1 ? Number(Math.sin(clock * 47) > -0.2) : 1;
      key.intensity = 0.5;
      bounce.intensity = 0.24;
      near.environmentIntensity = mix(0.3, 0.12, dead);
      lamp.color.set('#ffb266');
      lamp.position.set(0, -2.6, -2);
      lamp.intensity = 5 * (1 - smooth(0.4, 0.8, u));
      s.position.set(0, 0, 0);
      s.rotation.set(0.03 + 0.16 * dead, 0, 0.05 * Math.sin(clock * 0.5) + 0.3 * smooth(0.8, 1.1, u));
      pilot.thrust(0.6 * (1 - dead) * stutter, clock);
      pilot.power((1 - dead) * stutter);
      look(
        from.set(mix(1.1, 0.7, e), mix(2.2, 2.9, e), mix(4.6, 5.4, e)),
        at.set(0, mix(-0.9, -1.5, e), -7),
        mix(52, 56, e),
        clock,
        0.003
      );
    } else if (cut === 6) {
      // Nothing lit is left but the gate, still sending its forecast.
      const e = smooth(-0.1, 1.1, u);
      city.uniforms.gone.value = 2;
      gate.root.position.set(16, 16, -118);
      gate.root.rotation.set(0, -0.25, 0);
      gate.root.scale.setScalar(1.5);
      day.intensity = 0.7;
      shine.intensity = 0.4;
      far.environmentIntensity = 0.24;
      const turn = mix(-0.75, 0.75, u);
      gate.light(Math.PI + turn - 0.13 - gate.root.rotation.y, 1.2, camera);
      const near_ = Math.exp(-(((u - 0.55) / 0.11) ** 2));
      city.uniforms.flash.value = 0.12 + 0.5 * near_;
      key.intensity = 0.12;
      bounce.intensity = 0.1;
      near.environmentIntensity = 0.1;
      lamp.position.set(3, 3, -9);
      lamp.intensity = 14 + 90 * near_;
      s.position.set(-1.1, 0.1, -2.6);
      s.rotation.set(0.5 + 0.12 * u, 0.7 + 0.2 * u, 0.6 + 0.3 * u);
      pilot.thrust(0, clock);
      pilot.power(0);
      air(1);
      look(
        from.set(mix(0.5, 0.2, e), mix(0.4, 0.7, e), mix(3.2, 2.6, e)),
        at.set(mix(0.9, 1.2, e), mix(0.8, 1.1, e), -10),
        46,
        clock,
        0.003
      );
    } else {
      // That was a forecast. The engines are lit, and the pilot turns towards the road.
      const settle = options.still ? smooth(0.6, 1, u) : smooth(0.42, 0.985, u);
      const wake = smooth(0, 0.16, u);
      flash.setRGB(0.3 * (1 - wake), 0.24 * (1 - wake), 0.4 * (1 - wake));
      s.rotation.set(0, 0, -0.2 * Math.sin(Math.PI * smooth(0.05, 0.6, u)));
      pilot.thrust(mix(0.35, 0.95, smooth(0.05, 0.5, u)), clock);
      look(
        from.set(mix(-2.6, 0, settle), mix(0.7, 1.7, u), mix(3.4, 4.6, u)),
        at.set(mix(0.5, 0, settle), mix(0.3, 0, settle), mix(-1.4, 0, settle)),
        42,
        clock,
        0.004 * (1 - settle)
      );
      director.settle(settle, options.landing(), CHASE);
    }
  }

  const film: Film = {
    cues: soundtrack(options, CUES),
    resize: stage.resize,
    frame(time, clock, dt) {
      stage.pace(dt);
      const t = options.still ? (time >= LINES - 0.2 ? LINES : Math.floor(time) + 0.62) : Math.min(LINES, time);
      if (options.still) clock = 2.4 + Math.floor(time);
      globe.uniforms.drift.value = clock * 0.00006;
      city.uniforms.clock.value = clock;
      shot(t, clock);
      const beat = Math.floor(t),
        u = t - beat;
      const open = beat >= LINES ? 1 : smooth(0, beat ? 0.045 : 0.14, u);
      const close = beat < LINES - 1 ? 1 - smooth(0.965, 1, u) : 1;
      stage.develop.fade.value = options.still ? 1 : open * close;
      director.aim();
      sky.update(stage.height);
      stage.render(clock);
    },
    dispose() {
      sky.dispose();
      globe.dispose();
      violet.dispose();
      stage.dispose();
    },
  };
  await Promise.all([renderer.compileAsync(near, camera), renderer.compileAsync(far, camera)]);
  for (let line = 0; line < LINES; line++) film.frame(line + 0.5, 0, 0);
  return film;
}
