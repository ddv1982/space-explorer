import type { FilmCue } from '../systems/audio/FilmSound';
import * as THREE from 'three';
import { MODEL_BUILDERS } from '../shipyard';
import { createCage } from './cage';
import { UNIT, type Film, type FilmOptions } from './cast';
import { createGlobe } from './globe';
import { filmHull } from './hulls';
import { createLighthouse } from './lighthouse';
import { createRays } from './ray';
import { CHASE, createSet, V } from './set';
import { createYard } from './yard';
import { mix, smooth } from './stage';

const CUES: readonly FilmCue[] = [
  { at: 3.9, hush: 1.6 },
  { at: 4.1, swell: 0.8 },
  { at: 6.12, swell: 0.7 },
  // Then shut them down.
  { at: 8.5, hush: 1.8 },
  { at: 10.02, swell: 0.5 },
  { at: 10.12, pass: [0.35, -0.1], seconds: 4, size: 0.5 },
  { at: 11.5, pass: [-0.3, 0], seconds: 3, size: 0.35 },
];

const LINES = 12;

/** A machine the size of a town opens around something small and alive. The one who built it asks for it to stop. */
export async function createKeeper(canvas: HTMLCanvasElement, options: FilmOptions): Promise<Film> {
  const sun = V(-0.55, 0.42, -0.62).normalize();
  const set = createSet(canvas, options, {
    sun,
    dust: [0.04, 0.16, 0.16],
    vein: [0.1, 0.34, 0.3],
    disc: [0.92, 1, 0.8],
    warm: [0.95, 1, 0.8],
    limb: [0.24, 0.62, 0.55],
    below: [0.06, 0.24, 0.24],
    key: '#fff2d4',
    fill: ['#5fc2c0', '#1f5a5c'],
  });
  const { stage, camera, near, far, sky, key, bounce, lamp, day, shine, pilot, director } = set;
  const { look } = director;
  const { ship } = pilot;
  const globe = createGlobe(stage.renderer, 900, sun, {
    low: '#0d3a40',
    high: '#6fb89a',
    cloud: '#f2f4dc',
    air: '#5fe0c4',
    lamps: '#ffd27a',
  });
  const cage = createCage();
  const rays = createRays(sun, 7);
  const calf = rays[0],
    family = rays.slice(1);
  const forge = createYard();
  const gate = createLighthouse();
  far.add(globe.mesh, cage.root, calf.mesh, ...family.map(({ mesh }) => mesh), forge.root, gate.root);
  /** The light inside the machine. */
  const heart = new THREE.PointLight('#6dffd0', 0, 0, 1.1);
  far.add(heart);

  const hull = MODEL_BUILDERS.transit(0);
  hull.rotation.set(0, 0, 0);
  const first = filmHull(hull, UNIT * 0.9, 3);
  const convoy = Array.from({ length: 6 }, (_, i) => {
    const vessel = i ? first.clone() : first;
    far.add(vessel);
    return vessel;
  });

  const at = V(0, 0, 0),
    from = V(0, 0, 0),
    morning = V(0, 0, 0);

  const film = await set.film(LINES, CUES, (cut, u, clock) => {
    const e = smooth(-0.1, 1.1, u);
    const caged = cut <= 2 || cut === 4 || cut === 5;
    const yard = cut === 6 || cut === 7 || cut === 10;
    sun.set(-0.55, 0.42, -0.62).normalize();
    globe.mesh.visible = !yard && cut !== 9;
    globe.mesh.position.set(140, -950, -330);
    globe.mesh.rotation.set(0.4, 2.2, -0.2);
    globe.uniforms.drift.value = clock * 0.00006;
    cage.root.visible = caged;
    cage.root.position.set(0, 0, -20);
    cage.root.rotation.set(0, 0, 0);
    calf.mesh.visible = caged || cut === 3 || cut === 11;
    calf.mesh.position.copy(cage.root.position).add(at.set(0, 0, 2.6));
    calf.mesh.rotation.set(0.5, 0.5, 0);
    calf.mesh.scale.setScalar(3.1);
    calf.uniforms.beat.value = clock * 0.7;
    calf.uniforms.strength.value = 0.16;
    calf.uniforms.curl.value = 0.55;
    calf.uniforms.glow.value = 0.45;
    calf.uniforms.song.value = -1;
    calf.uniforms.scar.value = 1;
    calf.uniforms.day.value = 0.55;
    family.forEach((ray, i) => {
      ray.mesh.visible = cut === 3 || cut === 11;
      ray.uniforms.beat.value = clock * (0.85 - i * 0.03) + i * 1.7;
      ray.uniforms.song.value = -1;
      ray.uniforms.glow.value = 1;
      ray.uniforms.day.value = 0.9;
    });
    forge.root.visible = yard;
    gate.root.visible = cut === 9;
    for (const vessel of convoy) vessel.visible = cut === 10;
    forge.star.clock.value = clock;
    globe.uniforms.lamps.value.set('#ffd27a');
    heart.intensity = caged ? 60 : 0;
    heart.position.copy(cage.root.position).add(at.set(0, 0, 1));
    lamp.color.set('#7dffdc');
    let open = 0,
      power = 1;

    if (cut === 0) {
      // Each captive kept a city lit. You can see the city from here.
      sun.set(-0.62, -0.07, -0.78).normalize();
      globe.uniforms.lamps.value.set('#ffc866').multiplyScalar(3.2);
      cage.root.position.set(5, 5.5, -30);
      calf.mesh.position.copy(cage.root.position).add(at.set(0, 0, 2.6));
      heart.position.copy(cage.root.position);
      ship.position.set(-1.6, -0.5, 0);
      ship.rotation.set(0.05, -0.12, 0.05 * Math.sin(clock * 0.6));
      day.intensity = 2.6;
      look(
        from.set(mix(-3.2, -1.7, e), mix(1.7, 0.3, e), mix(7.4, 5, e)),
        at.set(mix(1.6, 1.1, e), mix(0.2, 0.75, e), -12),
        set.wide ? 50 : 46,
        clock
      );
    } else if (cut === 1) {
      // Close enough to count the scars.
      ship.visible = false;
      calf.uniforms.glow.value = 0.35 + 0.1 * Math.sin(clock * 1.4);
      calf.uniforms.curl.value = 0.35;
      day.intensity = 1.6;
      look(
        from.set(mix(4.4, 1.2, e), mix(4.6, 4.2, e), mix(-13, -11.6, e)),
        at.set(mix(1.1, 0, e), mix(0.2, 0.3, e), -17.6),
        set.wide ? 40 : 38,
        clock,
        0.004
      );
    } else if (cut === 2) {
      // A short pulse from the ship. A pause. Then the same pulse, from in there.
      const call = (u * 2.3) % 1;
      const ask = Math.exp(-(((call - 0.12) * 14) ** 2));
      calf.uniforms.song.value = mix(-0.1, 1.5, smooth(0.34, 0.9, call));
      calf.uniforms.glow.value = mix(0.5, 1, e);
      calf.uniforms.curl.value = mix(0.5, 0.25, e);
      lamp.position.set(0.1, 0.5, -1.9);
      lamp.intensity = 7 * ask;
      heart.intensity = 40 + 50 * smooth(0.4, 0.6, call) * (1 - smooth(0.7, 1, call));
      ship.position.set(set.wide ? -1.1 : -0.56, -0.35, 0);
      ship.rotation.set(0.03, -0.2, 0.05 * Math.sin(clock * 0.8));
      pilot.thrust(0.12, clock);
      look(
        from.set(mix(-0.3, 0.2, e), mix(0.7, 0.45, e), mix(4.8, 3.6, e)),
        at.set(0, 0.3, -12),
        set.wide ? 40 : 51,
        clock
      );
    } else if (cut === 3) {
      // The road follows the young. It always did.
      stage.focus.value = mix(1.35, -1.8, smooth(0.03, 0.38, u));
      ship.position.set(0.9, -0.9, 0.4);
      ship.rotation.set(0.1, 0.35, 0.16);
      const song = mix(-0.2, 1.4, (clock * 0.32) % 1);
      family.forEach(({ mesh, uniforms }, i) => {
        const lane = i % 2 ? 1 : -1;
        const size = 11 - i * 0.7;
        mesh.scale.setScalar(size);
        mesh.position.set(
          mix(26, -12, u) - i * 7.5 + 4,
          7 + lane * 3.4 + Math.sin(clock * 0.5 + i) * 0.8,
          -26 - i * 9 + lane * 3
        );
        mesh.rotation.set(0.12, 1.1, lane * 0.14);
        uniforms.strength.value = 0.9;
        uniforms.song.value = song - i * 0.16;
      });
      // One of them is flying in its mother's shadow.
      const mother = family[0].mesh;
      calf.mesh.scale.setScalar(3.2);
      calf.mesh.position.copy(mother.position).add(at.set(-1.4, -4.6, 2.2));
      calf.mesh.rotation.copy(mother.rotation);
      calf.uniforms.beat.value = clock * 1.7;
      calf.uniforms.strength.value = 0.95;
      calf.uniforms.curl.value = 0;
      calf.uniforms.scar.value = 0;
      calf.uniforms.day.value = 0.9;
      calf.uniforms.glow.value = 1;
      calf.uniforms.song.value = song - 0.1;
      look(
        from.set(mix(2.2, 1.2, e), mix(-1, -1.4, e), mix(5.6, 5.2, e)),
        at.set(mix(1.3, -1.2, e), mix(1, 1.7, e), -9),
        set.wide ? 54 : 48,
        clock
      );
    } else if (cut === 4) {
      // Eight arms let go, one after another.
      ship.visible = false;
      open = smooth(0.1, 1.02, u);
      power = 1 - 0.55 * smooth(0.4, 0.9, u);
      calf.uniforms.curl.value = mix(0.5, 0.06, smooth(0.4, 1, u));
      calf.uniforms.strength.value = mix(0.16, 0.5, smooth(0.45, 1, u));
      calf.uniforms.glow.value = mix(0.45, 1, e);
      look(
        from.set(mix(-7, -3, e), mix(-3.4, -1.6, e), mix(-3.5, 1.5, e)),
        at.set(0, mix(0.4, 0.2, e), -18),
        set.wide ? 46 : 44,
        clock,
        0.003
      );
    } else if (cut === 5) {
      // It does not look back at the machine. The machine goes dark behind it.
      open = 1;
      power = 0.45 * (1 - smooth(0.24, 0.62, u));
      const swim = smooth(-0.05, 1.05, u);
      calf.mesh.position.set(mix(0, 3.4, swim), mix(0, 1.7, swim), mix(-17.4, -1.4, swim));
      calf.mesh.rotation.set(-0.12, Math.PI + 0.24, 0.24 * Math.sin(clock * 0.8));
      calf.uniforms.beat.value = clock * 2;
      calf.uniforms.strength.value = 0.95;
      calf.uniforms.curl.value = 0;
      calf.uniforms.glow.value = 1;
      calf.uniforms.day.value = mix(0.6, 1, swim);
      heart.intensity = 60 * power;
      ship.position.set(-1.5, -0.35, 0);
      ship.rotation.set(0.02, -0.25, 0.1);
      pilot.thrust(0.1, clock);
      lamp.position.set(0.6, 1, -1.4);
      lamp.intensity = 5 * swim;
      look(from.set(mix(0.1, 0.4, e), mix(0.1, 0.5, e), mix(5.4, 6.2, e)), at.set(mix(0, 0.5, e), 0.5, -9), 46, clock);
    } else if (yard) {
      forge.open(cut === 10 ? mix(5, 9, e) : 0);
      forge.root.position.set(0, 3, -40);
      heart.color.set('#ffb45a');
      heart.position.set(0, 3, -38);
      heart.intensity = 260;
      day.intensity = 0.7;
      shine.intensity = 0.35;
      key.intensity = 0.7;
      bounce.intensity = 0.3;
      near.environmentIntensity = 0.3;
      forge.ward('#ff3f2a', (i) => {
        const on = cut === 6 ? smooth(0.12 + i * 0.045, 0.16 + i * 0.045, u) : 1;
        return cut === 10 ? 0 : on * (0.5 + 0.35 * Math.max(0, Math.sin(clock * 4.4 - i * 0.45)));
      });
      if (cut === 6) {
        // Warden protocol. Fourteen lamps, and all of them are red.
        lamp.color.set('#ff5038');
        lamp.position.set(0, 1.6, -4);
        lamp.intensity = 10 * smooth(0.12, 0.8, u);
        ship.position.set(-0.5, -0.45, 0);
        ship.rotation.set(0.04, 0, 0.05 * Math.sin(clock * 0.7));
        look(from.set(mix(1.6, 0.6, e), mix(0.1, 0.5, e), mix(6.4, 4.8, e)), at.set(0, 0.7, -10), 44, clock);
      } else if (cut === 7) {
        // My defences will resist you. It is not a threat. It is a fault report.
        ship.visible = false;
        look(
          from.set(mix(-12, -5, e), mix(-6, -1, e), mix(-19, -25, e)),
          at.set(mix(-1.5, 0, e), 3, -40),
          set.wide ? 48 : 46,
          clock,
          0.002
        );
      } else {
        // The convoy goes through the gap, small as sparks.
        convoy.forEach((vessel, i) => {
          const way = u * 0.7 + i * 0.19 - 0.3;
          vessel.position.set(
            Math.sin(i * 2.4) * mix(3.4, 1, Math.min(1, Math.max(0, way))),
            mix(-1.6, 3, Math.min(1, way)) + Math.cos(i * 1.9) * 0.8,
            mix(-2, -46, way)
          );
          vessel.rotation.set(0.08, 0, 0.1 * Math.sin(i + clock * 0.4));
        });
        key.intensity = 1.6;
        lamp.color.set('#ffc27a');
        lamp.position.set(0, 1.6, -4);
        lamp.intensity = 8;
        ship.position.set(0.9, -0.5, 0);
        ship.rotation.set(0.05, 0.08, -0.06);
        look(from.set(mix(-1, -0.4, e), mix(0.9, 0.7, e), mix(6.2, 5, e)), at.set(0, 0.8, -10), 46, clock);
      }
    } else if (cut === 8) {
      // Then shut them down.
      const off = smooth(0.5, 0.62, u);
      lamp.color.set(off > 0.5 ? '#7dffdc' : '#ff4a30');
      lamp.position.set(-1.6, 0.8, -1.5);
      lamp.intensity = 9 * Math.abs(1 - 2 * off) * (0.75 + 0.25 * Math.sin(clock * 9) * (1 - off));
      key.intensity = mix(0.5, 3, off);
      bounce.intensity = mix(0.2, 0.7, off);
      near.environmentIntensity = mix(0.22, 0.8, off);
      ship.rotation.set(0.02, 0, 0.04 * Math.sin(clock * 0.9));
      look(
        from.set(mix(-1.5, -1.25, e), mix(0.5, 0.42, e), mix(-2.1, -1.8, e)),
        at.set(0.02, 0.1, -0.2),
        34,
        clock,
        0.006
      );
    } else if (cut === 9) {
      // Nine thousand mornings, and somebody lit the lamp on every one of them.
      ship.visible = false;
      const days = options.still ? 0.08 : (1 - (1 - Math.min(1, u * 1.06)) ** 2.1) * 9;
      const a = days >= 9 ? 0.16 : (days * Math.PI * 2 + 0.16) % (Math.PI * 2);
      morning.set(-0.3, Math.sin(a) * 0.9 - 0.02, -Math.cos(a)).normalize();
      sun.copy(morning);
      day.position.copy(sun);
      const up = smooth(-0.08, 0.2, sun.y);
      day.intensity = 3.4 * up;
      day.color.set('#ffd9a0');
      shine.intensity = 0.1 + 0.5 * up;
      far.environmentIntensity = 0.06 + 0.3 * up;
      globe.mesh.visible = true;
      globe.mesh.position.set(0, -915, -170);
      globe.mesh.rotation.set(0.3, 0.8, 0);
      gate.root.position.set(1.5, 0.5, -34);
      gate.root.rotation.set(0, 0.35, 0);
      sky.uniforms.stars.value = 1 - 0.75 * up;
      look(
        from.set(mix(-4, -2.4, e), mix(-3, -4.4, e), mix(6, 1, e)),
        at.set(mix(1, 1.4, e), mix(1.4, 1.2, e), -34),
        set.wide ? 42 : 40,
        clock,
        0.002
      );
      gate.light(clock * 0.8, 1.1 - 0.5 * up, camera);
    } else {
      // Or someone could stay, and tend the light. The family comes along for part of the way.
      const settle = options.still ? smooth(0.6, 1, u) : smooth(0.5, 0.985, u);
      const away = smooth(0.42, 0.95, u);
      const song = mix(-0.2, 1.5, (clock * 0.36) % 1);
      [calf, ...family.slice(0, 4)].forEach(({ mesh, uniforms }, i) => {
        const side = i % 2 ? 1 : -1;
        const big = i ? 5.4 - i * 0.4 : 1.7;
        mesh.scale.setScalar(big);
        mesh.position.set(
          side * (i ? 5 + i * 2.1 : 2.7) * (1 + away * 1.6),
          (i ? 1.2 + i * 0.9 : 0.7) + away * (6 + i * 3) + 0.2 * Math.sin(clock + i),
          mix(i ? -3 - i * 5.5 : -2.4, -26 - i * 15, away)
        );
        mesh.rotation.set(0.3 * away, side * -0.3 * away, side * (0.1 + 0.35 * away));
        uniforms.beat.value = clock * (i ? 1.05 : 2.1) + i;
        uniforms.strength.value = 0.9;
        uniforms.curl.value = 0;
        uniforms.day.value = 1;
        uniforms.glow.value = 1;
        uniforms.song.value = song - i * 0.12;
        mesh.visible = away < 1;
      });
      for (const { mesh } of family.slice(4)) mesh.visible = false;
      ship.rotation.set(0, 0, 0.14 * Math.sin(Math.PI * smooth(0.05, 0.6, u)));
      pilot.thrust(mix(0.45, 0.95, u), clock);
      look(
        from.set(mix(-2.4, 0, settle), mix(0.6, 1.7, u), mix(4.8, 4.6, u)),
        at.set(mix(0.5, 0, settle), mix(0.6, 0, settle), mix(-3, 0, settle)),
        46,
        clock,
        0.004 * (1 - settle)
      );
      director.settle(settle, options.landing(), CHASE);
    }
    if (!yard) heart.color.set('#6dffd0');
    if (cut !== 9) {
      day.position.copy(sun);
      day.color.set('#fff2d4');
    }
    cage.update(clock, open, power);
  });
  const { dispose } = film;
  return {
    ...film,
    dispose() {
      globe.dispose();
      dispose();
    },
  };
}
