import * as THREE from 'three';
import type { ShipHullId } from '../config/shipHulls';
import { MODEL_BUILDERS } from '../shipyard';
import { filmHull, flare, plume } from './hulls';
import { createSky, reflections } from './sky';
import { createStage, mix, smooth } from './stage';
import { createStorm } from './storm';

/** Where the first combat frame draws the ship, in fractions of the view. */
interface Landing {
  x: number;
  y: number;
  /** CSS pixels per model unit. */
  scale: number;
}

export interface Film {
  /** `t` counts spoken lines: 3.5 is halfway through the fourth. `clock` never stops. */
  frame(t: number, clock: number, dt: number): void;
  resize(width: number, height: number, dpr: number): void;
  dispose(): void;
}

export interface OpeningOptions {
  hull: ShipHullId;
  /** Livery, as combat multiplies it over the sheet. */
  tint: number;
  engine: number;
  landing: () => Landing;
  /** Hold one composed frame per line instead of moving the camera. */
  still: boolean;
}

const UNIT = 0.05;
const SIGNAL = new THREE.Color(1, 0.56, 0.22);
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** A slow hand-held drift, so a locked camera still breathes. */
const sway = (clock: number, k: number) =>
  Math.sin(clock * 0.61 + k * 2.1) * 0.6 + Math.sin(clock * 0.23 + k * 5.3) * 0.8;

export async function createOpening(canvas: HTMLCanvasElement, options: OpeningOptions): Promise<Film> {
  const stage = createStage(canvas);
  stage.resize(canvas.clientWidth || 1280, canvas.clientHeight || 720, devicePixelRatio);
  const { camera, near, far, renderer, lens } = stage;
  const sun = V(-0.72, 0.17, -0.55).normalize();
  const sky = createSky(renderer, camera, sun);
  far.add(sky.mesh);
  const storm = createStorm(stage, sun);

  const warmth = reflections(renderer, sun, {
    warm: new THREE.Color(1, 0.66, 0.4),
    limb: new THREE.Color(0.5, 0.42, 0.55),
    below: new THREE.Color(0.1, 0.13, 0.26),
  });
  const cold = reflections(renderer, V(0.5, 0.35, -0.8).normalize(), {
    warm: new THREE.Color(0.7, 0.9, 1),
    limb: new THREE.Color(0.1, 0.34, 0.5),
    below: new THREE.Color(0.02, 0.05, 0.12),
  });

  const key = new THREE.DirectionalLight('#ffc08a', 4.2);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -1.7, right: 1.7, top: 1.7, bottom: -1.7, near: 1, far: 30 });
  key.shadow.normalBias = 0.006;
  key.shadow.bias = -0.0006;
  key.shadow.radius = 3;
  const bounce = new THREE.HemisphereLight('#5b6fb0', '#2c3a6a', 0.55);
  /** The signal, wherever it is. It lights whatever faces it. */
  const signal = new THREE.PointLight(SIGNAL, 0, 0, 1.2);
  near.add(key, key.target, bounce, signal);

  function flyer(file: string, engine: THREE.ColorRepresentation, bay?: number) {
    const ship = filmHull(MODEL_BUILDERS[file](0), UNIT, bay);
    const jets = [-1, 1].map((side) => {
      const jet = plume(engine, 0.085, 1.5);
      jet.mesh.position.set(side * 3.12 * UNIT, 1.45 * UNIT, 17.5 * UNIT);
      ship.add(jet.mesh);
      return jet;
    });
    const wash = new THREE.PointLight(engine, 0, 2.4, 1.6);
    wash.position.set(0, 0.35, 1.25);
    ship.add(wash);
    return {
      ship,
      thrust(power: number, clock: number) {
        for (const jet of jets) {
          jet.uniforms.thrust.value = power;
          jet.uniforms.clock.value = clock;
          jet.mesh.visible = power > 0.01;
        }
        wash.intensity = power * 0.55;
      },
    };
  }

  const kestrel = flyer('kestrel', '#3dffc4');
  const file = options.hull === 'vanguard' ? 'player' : options.hull;
  const pilot = flyer(file, options.engine);
  const livery = new THREE.Color().setHex(options.tint, THREE.SRGBColorSpace);
  const painted = new Set<THREE.Material>();
  pilot.ship.traverse((part) => {
    if (!(part instanceof THREE.Mesh) || !(part.material instanceof THREE.MeshStandardMaterial)) return;
    if (!painted.has(part.material)) part.material.color.multiply(livery);
    painted.add(part.material);
  });
  near.add(kestrel.ship, pilot.ship);
  // Elara's bridge light: the only warm thing on the ship.
  const bridge = flare('#ffb45e');
  bridge.uniforms.size.value = 0.6;
  bridge.uniforms.streak.value = 0.25;
  bridge.mesh.position.set(0, 0.34, -0.36);
  kestrel.ship.add(bridge.mesh);
  let cabin: THREE.MeshPhysicalMaterial | undefined;
  kestrel.ship.traverse((part) => {
    if (!(part instanceof THREE.Mesh)) return;
    const material = part.material;
    if (material instanceof THREE.MeshPhysicalMaterial && material.roughness < 0.1) cabin = material;
  });
  cabin?.emissive.set('#ff9a3c');

  /** Far off, the signal is a star. It stays behind the clouds. */
  const star = flare(SIGNAL);
  far.add(star.mesh);
  const spark = flare(SIGNAL);
  near.add(spark.mesh);

  // Ships that should not be there, hanging in the light.
  const lost = new THREE.Group();
  for (const [name, frame, x, y, z, size, yaw, roll] of [
    ['command', 0, -17, 9, -15, 0.2, 0.5, 0.1],
    ['transit', 0, 18, 7, -18, 0.17, -1.1, -0.16],
    ['transit', 1, 9, 12, -30, 0.13, 0.4, 0.2],
    ['transit', 1, -9, 13, -34, 0.12, -0.5, 0.3],
    ['bastion', 0, 12, 8, -2, 0.09, 2.2, -0.3],
    ['falcon', 0, -11, 7, 1, 0.08, -2.4, 0.5],
    ['frontier', 2, 27, 13, -36, 0.16, 0.4, -0.5],
    ['command', 1, -29, 13, -38, 0.17, -0.9, 0.15],
  ] as const) {
    const ship = filmHull(MODEL_BUILDERS[name](frame), size, 3);
    ship.position.set(x, y, z);
    ship.rotation.set(roll, yaw, roll * 0.7);
    lost.add(ship);
  }
  const lostLight = new THREE.PointLight(SIGNAL, 0, 0, 1);
  far.add(lost, lostLight, new THREE.HemisphereLight('#3f4f86', '#6a4a30', 0.35));
  lostLight.position.set(0, 2, -6);

  /** The message itself: thin rings of light opening out from the star, one per beat. */
  const ring = { power: { value: 0 }, size: { value: 1 } };
  const wave = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms: ring,
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
      vertexShader: `uniform float size; varying vec2 q;
        void main(){ q=position.xy; vec4 e=modelViewMatrix*vec4(0.,0.,0.,1.); e.xy+=q*size; gl_Position=projectionMatrix*e; }`,
      fragmentShader: `varying vec2 q; uniform float power;
        void main(){ float r=length(q), a=0.;
          for(int i=0;i<3;i++){ float d=r-(.9-float(i)*.13); a+=(exp(-d*d*(d>0.?90000.:2600.))+.10*exp(-abs(d)*22.))*(1.-.27*float(i)); }
          gl_FragColor=vec4(vec3(1.,.6,.27)*a*smoothstep(1.,.95,r)*power,0.); }`,
    })
  );
  wave.frustumCulled = false;
  near.add(wave);

  const target = V(0, 0, 0);
  const up = V(0, 1, 0);
  let base = 40;
  /** How much the frame is widened for portrait, and lifted clear of the captions. */
  let room = 1;

  function look(from: THREE.Vector3, at: THREE.Vector3, fov: number, clock: number, shake = 0.004) {
    const reach = from.distanceTo(at) * shake;
    camera.position.set(
      from.x + sway(clock, 1) * reach,
      from.y + sway(clock, 2) * reach,
      from.z + sway(clock, 3) * reach
    );
    base = fov;
    target.copy(at);
    up.set(0, 1, 0);
  }

  const at = V(0, 0, 0);
  const from = V(0, 0, 0);
  const home = V(-19, 7.5, -70);
  const bend = V(0, 0, 0);
  const bolts = [
    [-70, 9, 30, 2.7, 0.35],
    [60, 8, -50, 3.9, 0.2],
    [-25, 9, 95, 5.3, 0.6],
  ] as const;

  function weather(clock: number) {
    bolts.forEach(([x, y, z, period, offset], i) => {
      const beat = (clock / period + offset) % 1;
      const strike = beat < 0.09 ? Math.max(0, Math.sin(beat * 210)) * (1 - beat / 0.09) : 0;
      const turn = Math.floor(clock / period + offset) * 2.4;
      storm.lamps[i + 1].set(x + Math.cos(turn) * 34, y, z + Math.sin(turn) * 34, 26);
      storm.lampColours[i + 1].setRGB(1.6, 1.9, 3.6).multiplyScalar(strike * 2.2);
    });
  }

  /** Kestrel's half: five shots over the storm, ending in the fold. */
  function above(t: number, clock: number) {
    const k = kestrel.ship;
    const eye = t < 3 ? 0 : 36 * smooth(2.98, 3.75, t) + 5 * smooth(3.75, 4.6, t);
    storm.uniforms.eye.value = eye;
    const open = smooth(3, 3.6, t);
    storm.uniforms.core.value.copy(SIGNAL).multiplyScalar(1.05 * open + 0.7 * smooth(4.2, 4.8, t));
    lost.visible = t > 3;
    lostLight.intensity = 34 * open;
    star.mesh.visible = open > 0;
    star.mesh.position.set(0, 1, -5);
    star.uniforms.size.value = mix(20, 46, open) * (1 + 0.6 * smooth(4, 4.8, t));
    star.uniforms.power.value = open * 0.42;
    lens.z = 0;
    lens.w = 0;
    stage.flash.setRGB(0, 0, 0);
    weather(clock);
    storm.lampColours[0].setRGB(0, 0, 0);
    kestrel.thrust(0.85, clock);
    bridge.uniforms.power.value = 0.55 + 0.1 * Math.sin(clock * 2.3);
    signal.intensity = 0;
    k.rotation.set(0, 0, 0);
    if (cabin) cabin.emissiveIntensity = 0.3 + 0.05 * Math.sin(clock * 2.3);

    if (t < 1) {
      // One ship, and weather the size of a continent.
      k.position.set(6, 47, 205 - 16 * t);
      k.rotation.set(0.02, 0.05, 0.05 + 0.04 * Math.sin(clock * 0.7));
      look(
        from.set(k.position.x + mix(5.6, 9.5, t), k.position.y + mix(1.5, 4.2, t), k.position.z + mix(6.5, 15, t)),
        at.set(k.position.x - mix(1.5, 6, t), k.position.y - mix(0.5, 1.5, t), k.position.z - 16),
        40,
        clock
      );
    } else if (t < 2) {
      // The message is in her own voice. Close on the one lit window.
      const u = t - 1;
      k.position.set(2, 44, 150 - 6 * u);
      k.rotation.set(0.015, 0, 0.03 * Math.sin(clock * 0.8) - 0.03);
      const voice = Math.max(0, Math.sin(clock * 9) * Math.sin(clock * 5.3 + 1)) * smooth(0.1, 0.3, u);
      if (cabin) cabin.emissiveIntensity = 0.26 + 0.75 * voice;
      bridge.uniforms.power.value = 0.3 + 0.5 * voice;
      look(
        from.set(
          k.position.x + mix(1.75, 1.05, smooth(0, 1, u)),
          k.position.y + mix(0.78, 0.66, u),
          k.position.z - mix(2.5, 1.55, smooth(0, 1, u))
        ),
        at.set(k.position.x + 0.02, k.position.y + 0.1, k.position.z - 0.1),
        32,
        clock,
        0.006
      );
    } else if (t < 3) {
      // Something travels under the clouds, and she follows.
      const u = t - 2;
      const run = smooth(-0.1, 1.05, u);
      const x = mix(-62, -8, run),
        z = mix(96, 20, run);
      const pulse = 0.45 + 0.55 * Math.max(0, Math.sin(clock * 5.2)) ** 2;
      storm.lamps[0].set(x, 5, z, 19);
      storm.lampColours[0].copy(SIGNAL).multiplyScalar(1.9 * pulse * smooth(0, 0.16, u));
      k.position.set(mix(-32, -4, run), 32, mix(108, 52, run));
      k.rotation.set(-0.08, 0.46, 0.2);
      look(
        from.set(k.position.x + 11 - 5 * u, 66 - 5 * u, k.position.z + 13),
        at.set(k.position.x - 9, 4, k.position.z - 21),
        44,
        clock
      );
    } else if (t < 4) {
      // The storm opens. There are ships inside.
      const u = t - 3;
      k.position.set(mix(4.6, 3.2, u), mix(37, 33, u), mix(79, 68, u));
      k.rotation.set(-0.16, 0.08, 0.1 * Math.sin(clock * 0.6));
      signal.position.set(0, 14, 0);
      signal.intensity = 30 * open;
      look(
        from.set(mix(9.5, 7.5, u), mix(40.5, 37, u), mix(92, 81, u)),
        at.set(mix(1.5, 0.6, u), mix(12, 7, u), 4),
        40,
        clock
      );
    } else {
      // She follows the light, and the light closes behind her.
      const u = t - 4;
      const dive = smooth(0, 0.86, u);
      k.position.set(mix(1.6, 0, dive), mix(27, 5, dive), mix(46, 3, dive));
      k.rotation.set(mix(-0.36, -0.5, u), 0.03, 0.5 * smooth(0.1, 0.5, u) - 0.75 * smooth(0.45, 0.85, u));
      kestrel.thrust(1.1, clock);
      signal.position.set(0, 1, -5);
      signal.intensity = 26 + 30 * dive;
      star.uniforms.power.value = 0.42 + 0.7 * dive;
      look(
        from.set(
          k.position.x + mix(2.6, 0.7, dive),
          k.position.y + mix(2.4, 1.6, dive),
          k.position.z + mix(5.4, 4.2, dive)
        ),
        at.set(mix(0.6, 0, dive), k.position.y - mix(3.4, 1.4, dive), k.position.z - 8),
        mix(42, 56, dive),
        clock,
        0.004 + 0.012 * dive
      );
      const fold = Math.max(0, (u - 0.6) / 0.3);
      lens.z = 0.035 * smooth(0.3, 0.66, u) ** 2 + Math.min(6, fold ** 4 * 3);
      lens.w = 1.4 * smooth(0.5, 0.88, u);
      const burst = Math.exp(-(((u - 0.86) / 0.022) ** 2));
      stage.flash.copy(SIGNAL).multiplyScalar(2.6 * burst);
    }
  }

  /** The pilot's half: six days later, somewhere quiet. */
  function apart(t: number, clock: number) {
    const s = pilot.ship;
    const u = t - 5;
    lens.z = lens.w = 0;
    stage.flash.setRGB(0, 0, 0);
    // Light warms the cabin first. Then the source, and three rings going past.
    const cut = 0.4;
    const swept = smooth(cut + 0.06, cut + 0.24, u);
    spark.mesh.visible = wave.visible = u >= cut;
    spark.mesh.position.copy(home);
    spark.uniforms.size.value = 24;
    spark.uniforms.power.value = mix(0.75, 0.3, smooth(0.9, 1.7, u));
    wave.position.copy(home);
    const spread = (u - cut) / 0.42;
    ring.size.value = 3 + 74 * Math.max(0, spread) ** 1.6;
    ring.power.value = 1.5 * smooth(0, 0.1, spread) * (1 - smooth(0.75, 1.15, spread));

    // Turn to the light, then fall in behind the ship and rise to the flight view.
    const settle = smooth(1.22, 1.93, u);
    const heading = mix(-1.25, 0.26, smooth(cut + 0.12, 1.12, u)) * (1 - smooth(1.12, 1.6, u));
    const bank = 0.6 * Math.sin(Math.PI * smooth(cut + 0.12, 1.16, u)) * (1 - settle);
    s.position.set(0, 0, 0);
    s.rotation.set(0.03 * sway(clock, 1) * (1 - settle), heading, bank);
    pilot.thrust(0.05 + 0.2 * swept + 0.95 * smooth(0.86, 1.25, u) * (1 - 0.45 * settle), clock);

    if (u < cut) {
      const e = smooth(-0.1, cut + 0.1, u);
      const warm = smooth(0.1, cut, u);
      signal.position.set(3.4, 1.5, -1.9);
      signal.intensity = 9 * warm * (0.8 + 0.2 * Math.sin(clock * 5.2));
      look(
        from.set(mix(2.2, 1.62, e), mix(0.5, 0.62, e), mix(-1.35, -0.95, e)),
        at.set(mix(0.12, 0.2, e), 0.12, -0.04),
        33,
        clock,
        0.007
      );
      return 0;
    }
    signal.position
      .copy(home)
      .multiplyScalar(0.05)
      .setY(home.y * 0.05 + 0.4);
    signal.intensity = (10 * Math.exp(-(((u - cut - 0.16) / 0.13) ** 2)) + 1.6) * (1 - smooth(1.3, 1.8, u));
    const e = smooth(cut, 1.5, u);
    look(
      from.set(mix(1.9, 0, e), mix(0.4, 1.25, e), mix(3.4, 3.9, e)),
      at.set(mix(-0.75, 0, e), mix(0.55, 0.1, e), mix(-1, -1, e)),
      36,
      clock,
      0.007 * (1 - settle)
    );
    if (settle <= 0) return 0;
    // Overhead, exactly where combat will draw the ship.
    const { x, y, scale } = options.landing();
    const fov = mix(36, 16, settle);
    const tall = stage.height * (UNIT / scale);
    const wide = stage.width * (UNIT / scale);
    const high = tall / 2 / Math.tan(THREE.MathUtils.degToRad(8));
    const angle = mix(Math.atan2(camera.position.y, camera.position.z), Math.PI / 2 - 1e-4, settle);
    const range = Math.exp(mix(Math.log(camera.position.length()), Math.log(high), settle));
    // Slide the ship to its start mark in screen space, so it never leaves the frame.
    const seen = (range * Math.tan(THREE.MathUtils.degToRad(fov / 2))) / (high * Math.tan(THREE.MathUtils.degToRad(8)));
    const dx = (0.5 - x) * wide * settle * seen,
      dz = (0.5 - y) * tall * settle * seen;
    camera.position.set(camera.position.x * (1 - settle) + dx, Math.sin(angle) * range, Math.cos(angle) * range + dz);
    target.set(target.x * (1 - settle) + dx, target.y * (1 - settle), target.z * (1 - settle) + dz);
    up.set(0, Math.cos(angle), -Math.sin(angle)).normalize();
    base = fov;
    return settle;
  }

  const film: Film = {
    resize(width, height, dpr) {
      stage.resize(width, height, dpr);
    },
    frame(time, clock, dt) {
      stage.pace(dt);
      const t = options.still ? (time >= 6.7 ? 7 : Math.min(6.12, Math.floor(time) + 0.42)) : Math.min(7, time);
      if (options.still) clock = 3.1 + Math.floor(time);
      const early = t < 4.9;
      kestrel.ship.visible = early;
      pilot.ship.visible = !early;
      wave.visible = spark.mesh.visible = false;
      star.mesh.visible = lost.visible = early;
      near.environment = far.environment = (early ? warmth : cold).texture;
      near.environmentIntensity = early ? 1 : 0.9;
      far.environmentIntensity = 0.25;
      sky.uniforms.sun.value = sun;
      sky.uniforms.sunColour.value.setRGB(1, 0.72, 0.42).multiplyScalar(early ? 1 : 0);
      sky.uniforms.stars.value = early ? 0.8 : 1.15;
      let settled = 0;
      if (early) {
        above(t, clock);
        key.color.set('#ffb680');
        key.intensity = 4.6;
        key.position.copy(kestrel.ship.position).addScaledVector(sun, 12);
        key.target.position.copy(kestrel.ship.position);
        bounce.intensity = 0.7;
      } else {
        settled = apart(Math.max(5, t), clock);
        key.color.set('#d8ecff');
        key.intensity = mix(1.25, 3.4, settled);
        key.position.set(mix(4, -7, settled), 6, mix(-8, -5, settled));
        key.target.position.set(0, 0, 0);
        bounce.intensity = mix(0.18, 0.6, settled);
      }
      stage.develop.fade.value =
        smooth(0, 0.16, options.still ? 1 : t) *
        (early ? 1 - smooth(4.885, 4.9, t) : options.still ? 1 : smooth(5.02, 5.2, t));

      const aspect = stage.width / stage.height;
      room = mix(Math.min(2.2, Math.max(1, 1.28 / aspect)), 1, settled);
      camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(base / 2)) * room));
      camera.up.copy(up);
      camera.lookAt(target);
      const lift = (aspect < 1 ? 0.07 : 0.045) * (1 - settled) * stage.height;
      camera.setViewOffset(stage.width, stage.height, 0, lift, stage.width, stage.height);
      camera.updateMatrixWorld();
      sky.update(stage.height);
      lens.x = 0.5;
      lens.y = 0.5;
      if (early && t >= 4) {
        const p = bend.copy(star.mesh.position).project(camera);
        lens.x = p.x * 0.5 + 0.5;
        lens.y = p.y * 0.5 + 0.5;
      }
      stage.render(clock, early ? (veil) => storm.draw(veil, clock) : undefined);
    },
    dispose() {
      storm.dispose();
      sky.dispose();
      warmth.dispose();
      cold.dispose();
      stage.dispose();
    },
  };

  // Both halves compile before the first word, so no cut waits for a shader.
  far.add(new THREE.Group());
  await Promise.all([renderer.compileAsync(near, camera), renderer.compileAsync(far, camera)]);
  for (const t of [1, 3.6, 4.7, 5.4, 6.5]) film.frame(t, 0, 0);
  return film;
}
