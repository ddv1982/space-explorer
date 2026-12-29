import type { FilmCue } from '../systems/audio/FilmSound';
import * as THREE from 'three';
import { elaraFlyer, type Film, type FilmOptions } from './cast';
import { createFolds, FOLD } from './folds';
import { flare, GLOW } from './hulls';
import { createLighthouse } from './lighthouse';
import { CHASE, createSet, V } from './set';
import { createStar } from './star';
import { mix, smooth } from './stage';

const CUES: readonly FilmCue[] = [
  // The same ship, upside down, on its way out.
  { at: 2.3, pass: [-0.4, 0.5], seconds: 3.2, size: 0.35 },
  // Six days in one breath, and the breath held.
  { at: 3.5, swell: 0.6 },
  { at: 3.74, hush: 1.8 },
  { at: 3.8, swell: 1 },
  { at: 6.02, swell: 0.6 },
  { at: 6.08, pass: [0.2, -0.2], seconds: 4.2, size: 0.6 },
];

const LINES = 7;

/** Behind the Veil, space is folded seven deep, and the warning Kestrel has followed comes out of it in its own voice. */
export async function createFarSide(canvas: HTMLCanvasElement, options: FilmOptions): Promise<Film> {
  const set = createSet(canvas, options, {
    sun: V(0.5, 0.55, 0.3).normalize(),
    dust: [0.1, 0.05, 0.22],
    vein: [0.09, 0.16, 0.38],
    disc: [0.7, 0.66, 1],
    warm: [0.8, 0.76, 1],
    limb: [0.38, 0.3, 0.78],
    below: [0.18, 0.1, 0.34],
    key: '#e6deff',
    fill: ['#7a6fd0', '#40206e'],
  });
  const { stage, camera, near, far, sky, key, bounce, lamp, day, shine, pilot, director } = set;
  const { look } = director;
  const { ship } = pilot;

  const folds = createFolds(sky.nebula, sky.uniforms.pixel);
  const star = createStar(34, '#ffb060', '#e0341a');
  const gate = createLighthouse();
  // The ship that stayed. One cabin is lit.
  const kept = elaraFlyer();
  kept.ship.scale.setScalar(1.7);
  far.add(folds.root, star.root, gate.root, kept.ship);

  /** The pilot's own ship, from the other side of the fold. */
  const other = ship.clone();
  near.add(other);

  // The signal, as rings that run through everything in their way.
  const rings = Array.from({ length: 5 }, () => {
    const uniforms = { power: { value: 0 } };
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(3.4, 0.022, 6, 120),
      new THREE.ShaderMaterial({
        uniforms,
        ...GLOW,
        vertexShader: 'void main(){ gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: 'uniform float power; void main(){ gl_FragColor=vec4(vec3(1.,.82,.52)*power*2.4,0.); }',
      })
    );
    near.add(ring);
    return { ring, uniforms };
  });

  // Two ways across: straight through the folds, and the long way around them.
  const road = (path: THREE.Curve<THREE.Vector3>, colour: string, girth: number) => {
    const uniforms = { drawn: { value: 0 }, colour: { value: new THREE.Color(colour) } };
    const line = new THREE.Mesh(
      new THREE.TubeGeometry(path, 260, girth, 6),
      new THREE.ShaderMaterial({
        uniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader:
          'varying float u; void main(){ u=uv.x; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: `varying float u; uniform float drawn; uniform vec3 colour;
          void main(){ gl_FragColor=vec4(colour*step(u,drawn)*(.55+5.*exp(-(drawn-u)*46.)),1.); }`,
      })
    );
    const head = flare(colour);
    head.uniforms.streak.value = 0.8;
    far.add(line, head.mesh);
    return {
      show(on: boolean) {
        line.visible = head.mesh.visible = on;
      },
      draw(drawn: number, size: number) {
        uniforms.drawn.value = drawn;
        head.uniforms.size.value = size;
        head.mesh.position.copy(path.getPoint(Math.min(1, drawn)));
      },
    };
  };
  const DEEP = -FOLD.step * (FOLD.count - 1);
  const straight = road(new THREE.LineCurve3(V(0, 0, DEEP - 34), V(0, 0, 40)), '#ffd48a', 0.16);
  const long = road(
    new THREE.CatmullRomCurve3(
      Array.from({ length: 25 }, (_, i) => {
        const v = i / 24;
        const a = v * Math.PI * 4.4 + 0.5;
        const r = 60 * Math.sin(Math.min(1, v * 1.25 + 0.02) * Math.PI * 0.62);
        return V(Math.cos(a) * r, Math.sin(a) * r, mix(DEEP - 34, 40, v));
      })
    ),
    '#7fd4ff',
    0.3
  );

  const at = V(0, 0, 0),
    from = V(0, 0, 0);

  return set.film(LINES, CUES, (cut, u, clock) => {
    const e = smooth(-0.1, 1.1, u);
    folds.root.visible = cut !== 5;
    folds.root.position.set(0, 0, -30);
    folds.root.rotation.set(0, 0, 0);
    folds.turn(clock);
    folds.uniforms.pulse.value = -4;
    folds.uniforms.light.value = 1;
    star.root.visible = cut === 3 || cut === 5;
    star.root.scale.setScalar(1);
    star.uniforms.clock.value = clock;
    star.uniforms.heat.value = 1;
    star.uniforms.fall.value = 0;
    gate.root.visible = kept.ship.visible = cut === 5;
    other.visible = cut === 2;
    straight.show(cut === 4);
    long.show(cut === 4);
    lamp.color.set('#ffd08a');
    for (const { ring } of rings) ring.visible = cut === 1;
    key.intensity = 2.6;

    if (cut === 0) {
      // Seven skies, one inside the other, and a light at the bottom of them.
      const beat = (clock * 0.42) % 1;
      folds.uniforms.pulse.value = 7 - beat * 9;
      lamp.position.set(0, 1.2, -5);
      lamp.intensity = 16 * Math.exp(-Math.abs(beat - 0.86) * 14);
      ship.rotation.set(0.03, 0.05, 0.06 * Math.sin(clock * 0.5));
      look(
        from.set(mix(3.4, 1.3, e), mix(-0.9, 0.5, e), mix(7.2, 4.4, e)),
        at.set(mix(-0.4, 0, e), mix(1.3, 0.7, e), -8),
        set.wide ? 52 : 46,
        clock
      );
    } else if (cut === 1) {
      // Play it. The rings run along the hull, nose to tail.
      stage.focus.value = mix(-1.6, 1.4, smooth(0.08, 0.54, u));
      ship.rotation.set(0, 0, 0.05 * Math.sin(clock * 0.8));
      let lit = 0;
      rings.forEach(({ ring, uniforms }, i) => {
        const run = (u * 1.7 + i / rings.length) % 1;
        const z = mix(-34, 7, run);
        ring.position.set(0, 0.05, z);
        ring.scale.setScalar(0.42 + 0.08 * Math.sin(i * 2.1));
        uniforms.power.value = smooth(0, 0.3, run) * (1 - smooth(0.86, 1, run)) * smooth(0, 0.1, u);
        lit += Math.exp(-((z / 1.5) ** 2)) * uniforms.power.value;
      });
      folds.uniforms.pulse.value = 7 - ((u * 1.7 * rings.length) % 1) * 7.4;
      lamp.position.set(-0.9, 0.9, -0.3);
      lamp.intensity = 6 * lit;
      key.intensity = 1.8;
      look(
        from.set(mix(-2.5, -1.9, e), mix(0.5, 0.75, e), mix(1.7, 2.8, e)),
        at.set(mix(0.7, 0.4, e), 0.05, set.wide ? mix(-2.8, -2.2, e) : -1),
        set.wide ? 46 : 54,
        clock,
        0.006
      );
    } else if (cut === 2) {
      // It is coming from us: the same ship, upside down, on its way out.
      folds.root.position.z = mix(10, 17, u);
      const pass = u * 1.12;
      other.position.set(mix(-1.4, 0.5, pass), mix(0.9, 1.35, smooth(0, 0.6, pass)), mix(-19, 7, pass ** 1.25));
      other.rotation.set(0, Math.PI, Math.PI + 0.1 * Math.sin(clock * 0.6));
      ship.rotation.set(0, 0, 0.1 * Math.sin(clock * 0.6));
      stage.lens.w = 0.5 * Math.sin(Math.PI * smooth(0.1, 0.95, u));
      lamp.color.set('#bcaeff');
      lamp.position.copy(other.position).add(at.set(0.4, 0.5, 2.6));
      lamp.intensity = 9;
      look(
        from.set(mix(1.1, 0.7, e), mix(0.25, -0.25, e), mix(4.1, 3.6, e)),
        at.set(0, mix(0.8, 0.95, e), -5),
        mix(48, 56, e),
        clock
      );
    } else if (cut === 3) {
      // The star behind the gate. It has six days left, and takes them in one breath.
      const fall = smooth(0.5, 0.8, u);
      const gone = smooth(0.8, 0.84, u);
      folds.root.position.z = FOLD.step * 4.4;
      star.root.position.set(0, 5, -150);
      star.root.scale.setScalar(mix(1, 0.05, fall ** 2.2));
      star.uniforms.fall.value = fall;
      star.uniforms.heat.value = (1 + 0.1 * Math.sin(clock * 5) * fall) * (1 - gone);
      const burst = Math.exp(-Math.max(0, u - 0.81) * 22) * gone;
      stage.flash.setRGB(0.95 * burst, 0.86 * burst, 0.75 * burst);
      stage.lens.set(0.5, 0.56, 0.012 * fall * (1 - gone), 0);
      folds.uniforms.light.value = mix(1, 0.32, gone) + burst;
      key.intensity = 0.25;
      bounce.intensity = 0.16;
      near.environmentIntensity = 0.16;
      lamp.color.set('#ff7a3c');
      lamp.position.set(0.5, 1.8, -7);
      lamp.intensity = 34 * (1 - gone) * mix(1, 0.4, fall) + 90 * burst;
      ship.position.set(-0.7, -0.35, 0);
      ship.rotation.set(0.05, 0.1, 0.1);
      pilot.thrust(0.25, clock);
      look(from.set(mix(0.9, 0.3, e), 0.35, mix(5.4, 4.6, e)), at.set(0, 0.75, -8), 44, clock, 0.004);
    } else if (cut === 4) {
      // Light goes straight through. Ships go around.
      folds.root.position.z = 0;
      ship.visible = false;
      straight.draw(smooth(0.06, 0.46, u) * 1.001, 9);
      long.draw(smooth(0.06, 1.7, u) * 0.94, 7);
      folds.uniforms.pulse.value = 7 - smooth(0.06, 0.46, u) * 8.6;
      folds.uniforms.light.value = 0.8;
      const a = mix(0.98, 1.3, e);
      look(
        from.set(Math.sin(a) * 158, mix(44, 62, e), DEEP / 2 + Math.cos(a) * 146),
        at.set(0, -3, DEEP / 2),
        set.wide ? 46 : 40,
        clock,
        0.001
      );
    } else if (cut === 5) {
      // Somebody has to keep the lamp turning.
      ship.visible = false;
      star.root.position.set(46, -14, -190);
      gate.root.position.set(0, 0, -20);
      gate.root.rotation.set(0, -0.36, 0);
      day.intensity = 0.5;
      shine.intensity = 0.4;
      far.environmentIntensity = 0.22;
      kept.ship.position.set(-4.4, -2.2, -4.6);
      kept.ship.rotation.set(0.05, 2.5, 0.06 * Math.sin(clock * 0.4));
      kept.thrust(0.06, clock);
      kept.cabin.emissiveIntensity = 0.8 + 0.1 * Math.sin(clock * 1.7);
      kept.bridge.uniforms.power.value = 0.8;
      look(
        from.set(mix(8.5, -2.1, e), mix(3.4, -0.9, e), mix(17, 0.4, e)),
        at.set(mix(0, -3.6, e), mix(0, -1.7, e), mix(set.wide ? -20 : -9, -5.6, e)),
        set.wide ? 46 : 56,
        clock,
        0.003
      );
      gate.light(clock * 0.62 + 2.2, 1, camera);
    } else {
      // Open the channel. Every sheet goes by, and on the other side it is only space again.
      const settle = options.still ? smooth(0.6, 1, u) : smooth(0.6, 0.985, u);
      const run = smooth(-0.35, 0.74, u);
      folds.root.position.z = mix(-14, FOLD.step * (FOLD.count + 1.4), run);
      folds.root.visible = run < 1;
      folds.uniforms.pulse.value = mix(-1, 8, run);
      stage.lens.w = -0.42 * Math.sin(Math.PI * smooth(0, 0.7, u));
      const rush = Math.sin(Math.PI * smooth(0, 0.75, u));
      lamp.color.set('#ffe0b0');
      lamp.position.set(0, 1.5, -4);
      lamp.intensity = 9 * rush * (0.6 + 0.4 * Math.sin(run * FOLD.count * Math.PI * 2));
      key.intensity = mix(2.4, 4, settle);
      ship.rotation.set(0, 0, 0.34 * Math.sin(Math.PI * 2 * smooth(0, 0.62, u)));
      pilot.thrust(mix(0.6, 1, smooth(0, 0.2, u)), clock);
      look(
        from.set(mix(-0.9, 0, settle), mix(0.9, 1.7, u), mix(4.2, 4.6, u)),
        at.set(0, mix(0.4, 0, settle), mix(-3, 0, settle)),
        mix(60, 42, smooth(0.45, 0.8, u)),
        clock,
        0.008 * (1 - settle)
      );
      director.settle(settle, options.landing(), CHASE);
    }
  });
}
