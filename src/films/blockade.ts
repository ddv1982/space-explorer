import type { FilmCue } from '../systems/audio/FilmSound';
import * as THREE from 'three';
import { MODEL_BUILDERS } from '../shipyard';
import { createBridgeWindow, createCarrier } from './carrier';
import { createDirector, pilotFlyer, UNIT, soundtrack, type Film, type FilmOptions } from './cast';
import { createGlobe } from './globe';
import { filmHull, flare } from './hulls';
import { createSky, reflections } from './sky';
import { createStage, mix, smooth } from './stage';

const CUES: readonly FilmCue[] = [
  { at: 0.95, hush: 1 },
  // It takes the whole line to pass overhead.
  { at: 1.02, swell: 0.9 },
  { at: 1.06, pass: [-0.25, 0.25], seconds: 6.5, size: 1 },
  { at: 3.1, swell: 0.5 },
  { at: 5.03, pass: [-0.8, -0.2], seconds: 3, size: 0.55 },
  { at: 5.12, pass: [0.8, 0.2], seconds: 3, size: 0.55 },
  { at: 5.21, pass: [-0.7, -0.1], seconds: 3, size: 0.55 },
];

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** The crossing shows ships from behind and a little above. The shipyard bakes that view at this angle. */
const CHASE = Math.PI / 2 - 1.11;
const LINES = 6;

/**
 * Over Gearhaven, something passes between the pilot and the sun. Veyra's fleet closes the road, and its
 * commander explains why.
 */
export async function createBlockade(canvas: HTMLCanvasElement, options: FilmOptions): Promise<Film> {
  const stage = createStage(canvas);
  stage.resize(canvas.clientWidth || 1280, canvas.clientHeight || 720, devicePixelRatio);
  const { camera, near, far, renderer } = stage;
  const sun = V(-0.62, 0.5, -0.42).normalize();
  const sky = createSky(renderer, camera, sun);
  sky.uniforms.dust.value.set(0.16, 0.08, 0.05);
  sky.uniforms.vein.value.set(0.07, 0.24, 0.26);
  const globe = createGlobe(renderer, 900, sun, {
    low: '#3a1f1a',
    high: '#b9813c',
    cloud: '#ffd9a6',
    air: '#5fb8b4',
    lamps: '#ffb347',
  });
  globe.mesh.position.set(120, -960, -260);
  globe.mesh.rotation.set(0.5, 1.1, 0.24);
  far.add(sky.mesh, globe.mesh);

  const brass = reflections(renderer, sun, {
    warm: new THREE.Color(1, 0.8, 0.55),
    limb: new THREE.Color(0.55, 0.42, 0.28),
    below: new THREE.Color(0.34, 0.22, 0.12),
  });
  near.environment = far.environment = brass.texture;

  const key = new THREE.DirectionalLight('#ffdcae', 4.4);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -1.9, right: 1.9, top: 1.9, bottom: -1.9, near: 1, far: 30 });
  key.shadow.normalBias = 0.006;
  key.shadow.bias = -0.0006;
  key.shadow.radius = 5;
  key.position.copy(sun).multiplyScalar(14);
  const bounce = new THREE.HemisphereLight('#5a7fa8', '#8a5a2c', 0.7);
  /** Light from the carrier's open dock, and later from its searchlight. */
  const lamp = new THREE.PointLight('#ffb468', 0, 0, 1.2);
  near.add(key, key.target, bounce, lamp);

  const day = new THREE.DirectionalLight('#ffdcae', 3.4);
  day.position.copy(sun);
  const shine = new THREE.HemisphereLight('#41597c', '#c98a45', 0.95);
  far.add(day, shine);

  const pilot = pilotFlyer(options);
  near.add(pilot.ship);

  // Nothing but a shadow: the edge of a hull, its masts and the gaps between its decks.
  const eclipse = new THREE.Group();
  const unseen = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  for (const [along, across, long, wide] of [
    [6.2, 0, 10, 8],
    [0.9, -0.55, 0.16, 1.1],
    [0.62, 0.4, 0.1, 0.8],
    [0.2, 0.05, 0.05, 0.05],
    [0.3, 0.1, 1.4, 0.05],
    [-0.35, 0.75, 0.05, 1.2],
  ] as const) {
    const plate = new THREE.Mesh(new THREE.BoxGeometry(long, 0.05, wide), unseen);
    plate.position.set(along, 0, across);
    plate.castShadow = true;
    eclipse.add(plate);
  }
  eclipse.quaternion.setFromUnitVectors(V(0, 1, 0), sun);
  near.add(eclipse);

  const carrier = createCarrier();
  far.add(carrier.root);
  const bridge = createBridgeWindow();
  bridge.root.position.set(0, 600, 0);
  far.add(bridge.root);

  // The line across the road: nine destroyers, each lighting up as the order reaches it.
  const line = new THREE.Group();
  const escort = filmHull(MODEL_BUILDERS.command(0), 0.32, 3);
  const beacons = Array.from({ length: 9 }, (_, i) => {
    const ship = i ? escort.clone() : escort;
    const reach = i - 4;
    ship.position.set(reach * 31, 6 + Math.abs(reach) * 1.4 - (i % 2) * 5, -Math.abs(reach) * 11);
    ship.rotation.y = Math.PI + reach * 0.07;
    const beacon = flare('#ff5a2c');
    beacon.uniforms.size.value = 17;
    beacon.uniforms.streak.value = 1.4;
    beacon.mesh.position.copy(ship.position).add(V(0, 3.4, 9));
    line.add(ship, beacon.mesh);
    return beacon;
  });
  far.add(line);

  // Three transports, waiting for a way through.
  const transports = [0, 1, 2].map((i) => {
    const model = MODEL_BUILDERS.transit(i % 2);
    // The route art poses its traffic at an angle.
    model.rotation.set(0, 0, 0);
    const ship = filmHull(model, UNIT * 1.1, 2);
    const light = flare('#8fe9ff');
    light.uniforms.size.value = 0.5;
    light.uniforms.streak.value = 0.3;
    light.mesh.position.set(0, 0.3, 1.5);
    ship.add(light.mesh);
    near.add(ship);
    return { ship, light };
  });

  const director = createDirector(stage);
  const { look } = director;
  const at = V(0, 0, 0),
    from = V(0, 0, 0);

  function shot(t: number, clock: number) {
    const s = pilot.ship;
    const cut = Math.min(LINES - 1, Math.floor(t));
    const u = t - cut;
    const wide = stage.width / stage.height > 1;
    s.visible = cut !== 2 && cut !== 4;
    carrier.root.visible = cut === 1 || cut === 2 || cut === 5;
    bridge.root.visible = cut === 4;
    line.visible = cut === 3;
    globe.mesh.visible = sky.mesh.visible = true;
    eclipse.visible = cut === 0;
    for (const { ship } of transports) ship.visible = cut === 5;
    s.position.set(0, 0, 0);
    s.rotation.set(0, 0, 0);
    lamp.intensity = 0;
    key.intensity = 4.4;
    bounce.intensity = 0.7;
    near.environmentIntensity = 0.95;
    far.environmentIntensity = 0.5;
    day.intensity = 3.4;
    shine.intensity = 0.95;
    pilot.thrust(0.55, clock);

    if (cut === 0) {
      // Late sun on the hull. Then an edge of darkness slides over it, from nose to tail.
      const pass = smooth(0.22, 0.92, u);
      eclipse.position.copy(sun).multiplyScalar(6);
      const slide = mix(-3.1, 4.4, pass);
      eclipse.position.add(at.set(slide, 0, 0).applyQuaternion(eclipse.quaternion).multiplyScalar(-1));
      const dark = smooth(0.45, 0.88, u);
      near.environmentIntensity = mix(0.95, 0.12, dark);
      bounce.intensity = mix(0.7, 0.16, dark);
      s.rotation.set(0.02 * Math.sin(clock * 0.7), 0, 0.05 * Math.sin(clock * 0.5) - 0.06);
      look(
        from.set(mix(-1.5, -2.1, u), mix(0.72, 0.95, u), mix(-2.3, -1.5, u)),
        at.set(0.06, 0.02, mix(-0.1, 0.1, u)),
        36,
        clock,
        0.006
      );
    } else if (cut === 1) {
      // Look up. It takes the whole line to pass overhead.
      const e = smooth(-0.15, 1.1, u);
      carrier.root.position.set(1.5, 15.5, mix(50, -46, e));
      carrier.root.rotation.set(0, 0, 0.04);
      key.intensity = 0.25;
      near.environmentIntensity = 0.4;
      const over = Math.exp(-(((carrier.root.position.z + 6) / 26) ** 2));
      lamp.position.set(0.4, 6, 0.4);
      lamp.intensity = 34 * over;
      s.rotation.set(0.05, 0, 0.07 * Math.sin(clock * 0.6));
      look(
        from.set(mix(1.5, 2.3, e), mix(-0.62, -1.05, e), mix(3.4, 4.6, e)),
        at.set(mix(0.4, 0, e), mix(1.05, 1.75, e), -1.6),
        mix(50, 58, e),
        clock,
        0.005
      );
    } else if (cut === 2) {
      // Forty lamps along the flank. Thirty-seven go out.
      const e = smooth(-0.1, 1.1, u);
      carrier.root.position.set(0, 0, 0);
      carrier.root.rotation.set(0, 0, 0);
      day.intensity = 2.3;
      look(
        from.set(mix(-50, -42, e), mix(7, 4.2, e), mix(-78, -52, e)),
        at.set(mix(-10, -13, e), mix(1.2, 0.6, e), mix(-14, 0, e)),
        wide ? 38 : 32,
        clock,
        0.002
      );
    } else if (cut === 3) {
      // The road closes, one red lamp after another.
      const e = smooth(-0.1, 1.1, u);
      line.position.set(0, -6, -122);
      beacons.forEach(({ uniforms }, i) => {
        const turn = (Math.abs(i - 4) * 2 + (i < 4 ? 1 : 0)) / 9;
        const on = smooth(0.1 + turn * 0.62, 0.15 + turn * 0.62, u);
        uniforms.power.value =
          on * (0.62 + 0.25 * Math.exp(-(u - 0.15 - turn * 0.62) * 9)) * (0.9 + 0.1 * Math.sin(clock * 3 + i));
      });
      const all = smooth(0.1, 0.8, u);
      lamp.color.set('#ff5a2c');
      lamp.position.set(0, 1.4, -5);
      lamp.intensity = 9 * all;
      day.intensity = 1.1;
      key.intensity = 1.6;
      s.rotation.set(0.04 * smooth(0.3, 0.6, u), 0, 0.04 * Math.sin(clock * 0.8));
      pilot.thrust(mix(0.6, 0.16, smooth(0.25, 0.6, u)), clock);
      look(
        from.set(mix(0.9, 0.3, e), mix(1.15, 0.85, e), mix(5.2, 4.1, e)),
        at.set(0, mix(0.62, 0.7, e), -6),
        mix(42, 48, e),
        clock
      );
    } else if (cut === 4) {
      // One lit window, and who is in it.
      const e = smooth(-0.1, 1.15, u);
      const y = bridge.root.position.y;
      day.intensity = 0.5;
      shine.intensity = 0.4;
      far.environmentIntensity = 0.3;
      bridge.uniforms.clock.value = clock;
      bridge.uniforms.glow.value = 1.05 + 0.05 * Math.sin(clock * 1.3);
      look(
        from.set(mix(5.2, 1.3, e), y + mix(1.7, 0.35, e), mix(13.5, 6.3, e)),
        at.set(mix(0.5, 0, e), y + mix(0.2, 0.02, e), 0),
        wide ? 34 : 30,
        clock,
        0.003
      );
    } else {
      // The way opens. Three transports fall in behind, and the picture becomes the crossing.
      const settle = options.still ? smooth(0.6, 1, u) : smooth(0.52, 0.985, u);
      carrier.root.position.set(mix(-34, -52, u), mix(21, 30, u), mix(-58, -40, u));
      carrier.root.rotation.set(0.02, -0.16, 0.05);
      lamp.color.set('#ffb468');
      lamp.position.set(-3, 3, -4);
      lamp.intensity = 7 * (1 - settle);
      transports.forEach(({ ship, light }, i) => {
        const come = smooth(0.02 + i * 0.09, 0.62 + i * 0.09, u);
        const side = [-1, 1, -1][i]!;
        ship.position.set(
          mix(-7 + i * 1.2, side * (2.3 + i * 0.9), come),
          mix(4.6, -0.3 + i * 0.35, come) + settle * 2.4,
          mix(-22 + i * 2, -2.4 - i * 2.2, come) - settle * (26 + i * 6)
        );
        ship.rotation.set(0, mix(-0.5, 0, come), side * 0.25 * Math.sin(Math.PI * come));
        light.uniforms.power.value = 0.7 * (1 - settle);
        ship.visible = settle < 0.97;
      });
      s.rotation.set(0, 0, 0.12 * Math.sin(Math.PI * smooth(0.05, 0.5, u)));
      pilot.thrust(mix(0.5, 0.95, smooth(0.3, 0.8, u)), clock);
      look(
        from.set(mix(2.4, 0, settle), mix(0.9, 1.7, u), mix(4.4, 4.6, u)),
        at.set(mix(-0.8, 0, settle), mix(0.7, 0, settle), mix(-2, 0, settle)),
        42,
        clock,
        0.004 * (1 - settle)
      );
      director.settle(settle, options.landing(), CHASE);
    }
    carrier.update(clock, cut === 2 ? smooth(0.2, 0.86, u) : cut > 2 ? 1 : 0, cut === 1 || cut === 5 ? 1 : 0.35);
    if (cut !== 3 && cut !== 5) lamp.color.set('#ffb468');
  }

  const film: Film = {
    cues: soundtrack(options, CUES),
    resize: stage.resize,
    frame(time, clock, dt) {
      stage.pace(dt);
      const t = options.still ? (time >= LINES - 0.2 ? LINES : Math.floor(time) + 0.62) : Math.min(LINES, time);
      if (options.still) clock = 2.4 + Math.floor(time);
      globe.uniforms.drift.value = clock * 0.00006;
      shot(t, clock);
      // Short dips to black between shots, like a breath.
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
      brass.dispose();
      stage.dispose();
    },
  };
  await Promise.all([renderer.compileAsync(near, camera), renderer.compileAsync(far, camera)]);
  for (const t of [0.5, 1.5, 2.5, 3.5, 4.5, 5.3]) film.frame(t, 0, 0);
  return film;
}
