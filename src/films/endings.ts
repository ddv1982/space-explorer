import type { FilmCue } from '../systems/audio/FilmSound';
import * as THREE from 'three';
import type { Ending } from '../config/story/memory';
import type { View } from '../systems/narrative/epilogue';
import { MODEL_BUILDERS } from '../shipyard';
import { elaraFlyer, flyer, paint, UNIT, type Film, type FilmOptions } from './cast';
import { createCircuit } from './circuit';
import { createGlobe } from './globe';
import { filmHull, flare, signalRings } from './hulls';
import { createLighthouse } from './lighthouse';
import { createRays } from './ray';
import { createSet, V } from './set';
import { mix, smooth } from './stage';
import { createYard } from './yard';

/** One picture per closing line, and then the credits. */
type EndingView = View | 'credit';

/** Who is still here, and what this flight decided. */
export interface Homecoming {
  ending: Ending;
  views: readonly EndingView[];
  convoys: number;
  veyra: boolean;
  korven: boolean;
  /** Undefined when the school ferry never called. */
  ferry?: 'safe' | 'missing';
  family: boolean;
}

/** What each shot sounds like, from the moment it starts. */
const SOUNDS: Partial<Record<EndingView, readonly FilmCue[]>> = {
  cradle: [
    { at: 0.02, hush: 1 },
    { at: 0.08, swell: 0.8 },
  ],
  departure: [{ at: 0.04, pass: [-0.3, 0.1], seconds: 4, size: 0.5 }],
  origin: [
    { at: 0.27, swell: 0.45 },
    { at: 0.62, pass: [-0.4, 0], seconds: 3, size: 0.35 },
  ],
  future: [{ at: 0.04, pass: [0.7, -0.1], seconds: 3.6, size: 0.35 }],
};
const soundOf = (views: readonly EndingView[], stays: boolean) =>
  views.flatMap((view, cut) => {
    const again = views.slice(0, cut).filter((v) => v === view).length;
    // The sun comes up on all of them at once. And at the very end, one ship flies on, unless it keeps watch.
    const cues: readonly FilmCue[] =
      view === 'dawn' && again % 3 === 2
        ? [{ at: 0.3, swell: 0.7 }]
        : view === 'credit' && again === 3 && !stays
          ? [{ at: 0.3, pass: [0, 0], seconds: 5, size: 0.4 }]
          : again
            ? []
            : (SOUNDS[view] ?? []);
    return cues.map((cue) => ({ ...cue, at: cut + cue.at }));
  });

/** The way home. Every ship in it is there because of something the pilot did. */
export async function createEnding(
  canvas: HTMLCanvasElement,
  options: FilmOptions & { homecoming: Homecoming }
): Promise<Film> {
  const { ending, views, convoys, veyra, korven, ferry, family } = options.homecoming;
  const sun = V(-0.6, 0.3, -0.7).normalize();
  const set = createSet(canvas, options, {
    sun,
    dust: [0.08, 0.1, 0.2],
    vein: [0.1, 0.22, 0.34],
    disc: [1, 0.82, 0.6],
    warm: [1, 0.86, 0.66],
    limb: [0.4, 0.56, 0.74],
    below: [0.1, 0.18, 0.32],
    key: '#ffe6c4',
    fill: ['#6f9ad0', '#2c4a78'],
    titled: true,
  });
  const { stage, camera, near, far, sky, key, bounce, lamp, day, pilot, director } = set;
  const { look } = director;
  const { ship } = pilot;
  const earth = createGlobe(stage.renderer, 900, sun, {
    low: '#123a6e',
    high: '#7f9a62',
    cloud: '#ffffff',
    air: '#6db4ff',
    lamps: '#ffc873',
  });
  const gate = createLighthouse();
  const yard = createYard();
  const circuit = createCircuit(sun);
  const rays = createRays(sun, family ? 6 : 0);
  const beacon = flare('#ffd08a');
  const rings = signalRings();
  const heart = new THREE.PointLight('#ffb45a', 0, 0, 1.1);
  far.add(earth.mesh, gate.root, yard.root, circuit.root, beacon.mesh, heart, ...rays.map(({ mesh }) => mesh));
  far.add(rings.mesh);

  const elara = elaraFlyer();
  near.add(elara.ship);
  const mates: ReturnType<typeof flyer>[] = [];
  const join = (file: string, engine: string, tint?: number) => {
    const mate = flyer(file, engine);
    if (tint) paint(mate.ship, tint);
    near.add(mate.ship);
    mates.push(mate);
  };
  if (veyra) join('player', '#3dffe0', 0x84ffed);
  if (korven) join('korven', '#ff9a4a');

  const vessel = (frame: number, scale: number) => {
    const model = MODEL_BUILDERS.transit(frame);
    // The route art poses its traffic at an angle.
    model.rotation.set(0, 0, 0);
    return filmHull(model, UNIT * scale, 3);
  };
  const patterns = [vessel(0, 1.7), vessel(1, 1.7)];
  const fleet = Array.from({ length: Math.min(14, 4 + convoys) }, (_, i) => {
    const hull = i < 2 ? patterns[i] : patterns[i % 3 ? 1 : 0].clone();
    const light = flare('#ffe2b0');
    light.uniforms.size.value = 2.2;
    light.uniforms.streak.value = 0.3;
    light.uniforms.power.value = 0.5;
    light.mesh.position.set(0, 0.7, 2.2);
    const root = new THREE.Group().add(hull, light.mesh);
    far.add(root);
    return root;
  });
  /** The school ferry. When it is missing, two lamps still mark its berth. */
  const lark = ferry === 'safe' ? vessel(1, 1.5) : undefined;
  if (lark) {
    const windows = flare('#ffd27a');
    windows.uniforms.size.value = 3;
    windows.uniforms.power.value = 0.8;
    windows.uniforms.streak.value = 0.4;
    windows.mesh.position.set(0, 0.9, 0.6);
    far.add(lark.add(windows.mesh));
  }
  const berth = ferry === 'missing' ? [-1, 1].map(() => flare('#ffd27a')) : [];
  for (const { mesh, uniforms } of berth) {
    uniforms.size.value = 3.6;
    far.add(mesh);
  }
  /** Years later, somebody new. */
  const survey = views.includes('future') ? flyer('falcon', '#8fe0ff') : undefined;
  if (survey) near.add(survey.ship);

  const at = V(0, 0, 0),
    from = V(0, 0, 0);
  /** The line of ships, from beside the camera to a place in the distance. */
  function stream(run: number, wide: number, high: number, start: number, end: number) {
    fleet.forEach((root, i) => {
      const lane = (i / fleet.length + run) % 1;
      const side = i % 2 ? 1 : -1;
      root.visible = true;
      root.scale.setScalar(1);
      root.position.set(
        side * wide * (0.35 + 0.65 * Math.abs(Math.sin(i * 2.3 + 1))) * (1 - lane * 0.72),
        high * (1 - lane * 0.6) + Math.sin(i * 1.9) * 1.7 * (1 - lane * 0.6),
        mix(start, end, lane)
      );
      root.rotation.set(0, 0, side * 0.06);
    });
  }
  /** The family goes where it likes. That is the point of it. */
  function swim(clock: number, x: number, y: number, z: number, spread: number, heading: number, size = 6) {
    rays.forEach(({ mesh, uniforms }, i) => {
      const calf = i === 1;
      const scale = calf ? size * 0.36 : size * (1 - i * 0.07);
      mesh.visible = true;
      mesh.scale.setScalar(scale);
      const side = i % 2 ? 1 : -1;
      const p = calf ? 0.3 : i;
      mesh.position.set(
        x + side * p * spread * 0.95 + 0.5 * Math.sin(clock * 0.4 + i),
        y + Math.sin(i * 2.7) * spread * 0.34 - (calf ? size * 0.4 : 0) + 0.4 * Math.sin(clock * 0.6 + i * 2),
        z - p * spread * 1.25
      );
      mesh.rotation.set(0.06, heading, side * 0.12 + 0.1 * Math.sin(clock * 0.4 + i));
      uniforms.beat.value = clock * (calf ? 1.9 : 0.95 - i * 0.04) + i * 1.6;
      uniforms.strength.value = 0.9;
      uniforms.song.value = mix(-0.2, 1.6, (clock * 0.3 - i * 0.07 + 1) % 1);
    });
  }

  const film = await set.film(views.length, soundOf(views, ending === 'guardian'), (cut, u, clock) => {
    // The shore is a painting. Home orbit stands in until it has loaded.
    const view = views[cut] === 'shore' ? 'harbour' : views[cut];
    const again = views.slice(0, cut).filter((v) => v === views[cut]).length;
    const e = smooth(-0.12, 1.12, u);
    for (const root of [earth.mesh, gate.root, yard.root, circuit.root, beacon.mesh, rings.mesh, elara.ship])
      root.visible = false;
    for (const root of [...fleet, ...mates.map((mate) => mate.ship), ...rays.map(({ mesh }) => mesh)])
      root.visible = false;
    for (const { mesh } of berth) mesh.visible = false;
    if (lark) lark.visible = false;
    if (survey) survey.ship.visible = false;
    heart.intensity = 0;
    sun.set(-0.6, 0.3, -0.7).normalize();
    earth.mesh.position.set(-160, -955, -300);
    earth.mesh.rotation.set(0.35, 1.9, -0.3);
    earth.uniforms.drift.value = clock * 0.00005;
    gate.root.scale.setScalar(1);
    gate.root.rotation.set(0, 0, 0);
    lamp.color.set('#ffc98a');
    yard.star.clock.value = clock;
    yard.root.position.set(0, 2, -44);
    yard.root.scale.setScalar(1);
    elara.cabin.emissiveIntensity = 0.7;
    elara.bridge.uniforms.power.value = 0.7;
    elara.ship.rotation.set(0, 0, 0.05 * Math.sin(clock * 0.6));
    elara.thrust(0.55, clock);
    sky.uniforms.dust.value.set(0.08, 0.1, 0.2);
    let turn = 0,
      shining = 0;

    const onWatch = ending === 'guardian' && view === 'credit';
    if (view === 'cradle') {
      stage.focus.value = 1.65 * (1 - smooth(0, 0.45, u));
      // The star the Architect was building around. What happens to it now is the ending.
      ship.position.set(1.5, -0.6, 0);
      ship.rotation.set(0.04, 0.16, 0.05 * Math.sin(clock * 0.6));
      sky.uniforms.dust.value.set(0.2, 0.09, 0.06);
      yard.root.visible = true;
      yard.open(ending === 'signal' ? mix(5, 11, e) : mix(3.4, 4.6, e));
      yard.star.heat.value = ending === 'signal' ? mix(0.95, 0.55, e) : 1;
      yard.ward(ending === 'signal' ? '#ff8a5a' : '#ffe2a0', (i) => {
        const on = smooth(0.08 + i * 0.05, 0.13 + i * 0.05, u);
        return ending === 'signal' ? 0.7 * (1 - on) : 0.75 * (ending === 'dawn' ? 1 : 0.55) * on;
      });
      heart.position.set(0, 2, -41);
      heart.intensity = 240;
      day.intensity = 0.8;
      key.intensity = 1.5;
      bounce.intensity = 0.45;
      near.environmentIntensity = 0.45;
      lamp.position.set(0.6, 1.6, -3.6);
      lamp.intensity = 9;
      stream(u * 0.12 + 0.2, 11, 3, -10, -38);
      if (rays.length) swim(clock, mix(-9, 3, u), 8, -26, 3.6, -0.9, 4.6);
      look(
        from.set(mix(-1.9, -0.6, e), mix(0.4, 1, e), mix(7, 5.6, e)),
        at.set(mix(-0.4, 0, e), mix(1, 1.2, e), -12),
        set.wide ? 50 : 46,
        clock
      );
    } else if (view === 'departure') {
      // Through the gate, home in the middle of it. Whoever stays behind holds the lamp.
      const stays = ending === 'guardian';
      gate.root.visible = earth.mesh.visible = true;
      earth.mesh.position.set(0, -905, -420);
      gate.root.position.set(0, 1.5, mix(-46, -20, stays ? e * 0.45 : e));
      shining = ending === 'signal' ? 1.1 * (1 - smooth(0.45, 0.8, u)) : 1.1;
      turn = clock * 0.55 + 2.4;
      stream(u * 0.4, 6, 1.2, 4, -64);
      if (lark) {
        lark.visible = true;
        lark.position.set(mix(-5, -2.4, e), 2.6, mix(-6, -24, e));
        lark.rotation.set(0, 0, 0.1);
      }
      if (rays.length) swim(clock, 13, 9, mix(-20, -44, u), 4, 0.12, 5);
      elara.ship.visible = !stays;
      elara.ship.position.set(-1.8, 0.55, mix(-1.6, -3, e));
      ship.position.set(stays ? 1.7 : 0.6, -0.4, stays ? 0.4 : 0);
      ship.rotation.set(0.02, stays ? 0.5 * smooth(0.2, 0.8, u) : 0, stays ? -0.16 * smooth(0.2, 0.8, u) : 0.05);
      pilot.thrust(stays ? 0.5 * (1 - smooth(0.2, 0.7, u)) : 0.75, clock);
      look(
        from.set(mix(1.6, 0.4, e), mix(0.8, 1.2, e), mix(6.4, 5.4, e)),
        at.set(0, mix(0.9, 1.1, e), -10),
        set.wide ? 52 : 46,
        clock
      );
    } else if (view === 'warning') {
      // One lit cabin, and the words that started all of this.
      ship.visible = false;
      const voice = Math.max(0, Math.sin(clock * 9) * Math.sin(clock * 5.3 + 1)) * smooth(0.05, 0.16, u);
      elara.ship.visible = true;
      elara.ship.position.set(0, 0, 0);
      elara.thrust(0.12, clock);
      elara.cabin.emissiveIntensity = 0.3 + 0.8 * voice;
      elara.bridge.uniforms.power.value = 0.3 + 0.5 * voice;
      gate.root.visible = rings.mesh.visible = true;
      gate.root.position.set(-8, 5, 38);
      gate.root.rotation.set(0, 0.5, 0);
      turn = clock * 0.5;
      shining = 0.8;
      const beat = (clock * 0.3) % 1;
      rings.mesh.position.copy(gate.root.position);
      rings.uniforms.size.value = 2 + 34 * beat ** 1.4;
      rings.uniforms.power.value = 1.3 * smooth(0, 0.1, beat) * (1 - smooth(0.6, 1, beat));
      key.intensity = 2.4;
      look(
        from.set(mix(1.9, 1.15, e), mix(0.66, 0.6, e), mix(-2.9, -1.9, e)),
        at.set(mix(0, 0.02, e), mix(0.14, 0.18, e), mix(0.2, -0.1, e)),
        mix(38, 33, e),
        clock,
        0.005
      );
    } else if (view === 'origin') {
      // The first light the pilot ever saw from here. The same three rings.
      const cue = 0.26;
      const warm = smooth(cue, cue + 0.2, u);
      const spread = (u - cue) / 0.4;
      beacon.mesh.visible = true;
      rings.mesh.visible = u > cue;
      beacon.mesh.position.set(-19, 7.5, -70);
      beacon.uniforms.colour.value.set('#ff9a4a');
      beacon.uniforms.size.value = 24;
      beacon.uniforms.power.value = 0.1 + 0.75 * warm;
      rings.mesh.position.copy(beacon.mesh.position);
      rings.uniforms.size.value = 3 + 74 * Math.max(0, spread) ** 1.6;
      rings.uniforms.power.value = 1.5 * smooth(0, 0.1, spread) * (1 - smooth(0.75, 1.15, spread));
      key.intensity = 0.6;
      bounce.intensity = 0.2;
      near.environmentIntensity = 0.3;
      lamp.position.set(-1.4, 0.8, -2.6);
      lamp.intensity = 7 * warm;
      ship.rotation.set(
        0.03,
        mix(-0.9, 0.26, smooth(cue + 0.06, 0.8, u)),
        0.4 * Math.sin(Math.PI * smooth(cue, 0.85, u))
      );
      pilot.thrust(mix(0.05, 0.9, smooth(0.6, 0.85, u)), clock);
      look(
        from.set(mix(1.9, 0.7, e), mix(0.4, 0.9, e), mix(3.4, 4, e)),
        at.set(mix(-0.75, -0.3, e), mix(0.55, 0.3, e), -1),
        38,
        clock,
        0.005
      );
    } else if (view === 'watch') {
      // I'll stay too. A ring, a lamp, a parked ship, and all the time there is.
      gate.root.visible = true;
      shining = 1.1;
      turn = clock * 0.5 + 1;
      day.intensity = 1.4;
      earth.mesh.visible = false;
      if (again) {
        gate.root.position.set(-3, 4.2, -17);
        ship.position.set(0.5, 0, 0);
        ship.rotation.set(0, 0.9, 0);
        const sweep = Math.max(0, Math.cos(turn)) ** 8;
        lamp.position.set(-1.6, 2.2, -4);
        lamp.intensity = 2 + 26 * sweep;
        key.intensity = 0.9;
        bounce.intensity = 0.35;
        near.environmentIntensity = 0.35;
        pilot.thrust(0, clock);
        look(from.set(mix(2.1, 1.5, e), mix(0.5, 0.75, e), mix(3.1, 3.7, e)), at.set(-0.2, 0.5, -2), 44, clock, 0.004);
      } else {
        gate.root.position.set(0, 0, -30);
        gate.root.rotation.set(0, 0.4, 0);
        ship.position.set(mix(0.9, 1.9, e), -1.2, -4);
        ship.rotation.set(-0.05, -0.3, 0.12 * (1 - e));
        pilot.thrust(0.4 * (1 - smooth(0.3, 0.8, u)), clock);
        look(
          from.set(mix(-2, -5.5, e), mix(-1.6, -3.4, e), mix(2, 7.5, e)),
          at.set(0.6, mix(-0.6, 0, e), -18),
          set.wide ? 44 : 42,
          clock,
          0.002
        );
      }
    } else if (view === 'future') {
      // The lamp still turns. Somebody follows it in, with tomorrow's weather.
      gate.root.visible = true;
      gate.root.position.set(0, 1.4, -30);
      gate.root.rotation.set(0, -0.3, 0);
      shining = 1.2;
      turn = clock * 0.5 + 2.6;
      sun.set(0.5, 0.12, -0.86).normalize();
      ship.visible = false;
      if (survey) {
        const come = smooth(-0.1, 1.1, u);
        survey.ship.visible = true;
        survey.ship.position.set(mix(2.6, -0.4, come), mix(-1.4, 0, come), mix(3.4, -4, come));
        survey.ship.rotation.set(0.08, 0.32 * (1 - come), 0.36 * (1 - come));
        survey.thrust(0.7, clock);
        lamp.position.copy(survey.ship.position).add(at.set(0, 1.2, -2));
        lamp.intensity = 5;
      }
      look(
        from.set(mix(-1.6, -0.6, e), mix(1.4, 0.9, e), mix(6.4, 4.8, e)),
        at.set(0, 0.6, -9),
        set.wide ? 48 : 44,
        clock
      );
    } else if (view === 'dawn') {
      // Fourteen worlds, each with somebody awake.
      if (again % 3 === 0) {
        yard.root.visible = true;
        yard.open(5);
        yard.star.heat.value = 1;
        yard.ward('#ffe2a0', (i) => 0.85 * smooth(i * 0.04, 0.1 + i * 0.04, u));
        heart.position.set(0, 2, -41);
        heart.intensity = 240;
        key.intensity = 1.8;
        lamp.position.set(0, 1.6, -3.6);
        lamp.intensity = 9;
        sky.uniforms.dust.value.set(0.2, 0.09, 0.06);
        stream(1 - ((u * 0.2) % 1), 9, 3, -6, -40);
        if (rays.length) swim(clock, mix(6, -5, u), 7.5, -20, 3.6, 0.9, 5);
        ship.position.set(-1.3, -0.5, 0);
        look(from.set(mix(1.6, 0.5, e), mix(1.4, 0.8, e), mix(6.6, 5.4, e)), at.set(0, 1.1, -12), 50, clock);
      } else if (again % 3 === 1) {
        circuit.root.visible = true;
        circuit.draw(1.02, clock);
        ship.visible = false;
        const a = mix(-1.2, -0.5, e);
        if (rays.length) swim(clock, mix(-6, 4, u), 5, 4, 5, -1.2, 5);
        look(
          from.set(Math.cos(a) * 50, mix(13, 26, e), Math.sin(a) * 50),
          at.set(0, -2, 0),
          set.wide ? 44 : 40,
          clock,
          0.002
        );
      } else {
        // The sun comes up on all of them at once.
        earth.mesh.visible = true;
        earth.mesh.position.set(0, -925, -230);
        sun.set(-0.05, mix(-0.1, 0.13, e), -1).normalize();
        stream(u * 0.16, 12, 4, -4, -60);
        if (rays.length) swim(clock, mix(9, 3, u), 7, -24, 4, 0.3, 5.4);
        elara.ship.visible = true;
        elara.ship.position.set(-1.9, 0.3, -1.4);
        ship.position.set(0.9, -0.3, 0);
        key.intensity = mix(0.7, 3.6, e);
        day.intensity = mix(0.4, 3, e);
        near.environmentIntensity = mix(0.3, 0.9, e);
        look(from.set(0, mix(0.6, 1.1, e), mix(5.4, 6.8, e)), at.set(0, 0.9, -8), 48, clock);
      }
    } else if (view === 'harbour') {
      // Home orbit. The gate is a harbour now, and the line of lamps goes all the way back.
      const close = again % 2 === 1;
      earth.mesh.visible = gate.root.visible = true;
      if (close) earth.mesh.position.set(120, -935, 260);
      gate.root.position.set(9, 5, -46);
      gate.root.rotation.set(0, -0.5, 0);
      shining = 0.7;
      turn = clock * 0.4 + 2;
      stream(1 - ((u * 0.18 + again * 0.31) % 1), 8, 2.6, -12, -52);
      elara.ship.visible = true;
      elara.ship.position.set(close ? -1.6 : 2.6, close ? 0.35 : 0.7, close ? 1 : -3.6);
      if (lark) {
        lark.visible = true;
        lark.position.set(mix(close ? -6 : -4.6, -2.6, e), mix(2.6, 1.7, e), close ? -7 : -11);
        lark.rotation.set(0.05, -0.5, 0.05);
      }
      berth.forEach(({ mesh, uniforms }, i) => {
        // The school ferry's place stays open.
        mesh.visible = true;
        mesh.position.set(-5.2 + i * 3.6, 1.6, -11);
        uniforms.power.value = 0.55 + 0.35 * Math.max(0, Math.sin(clock * 1.6));
      });
      if (rays.length) swim(clock, 14, 8, -36, 4, 0.7, 5);
      ship.rotation.set(0, 0, 0.05 * Math.sin(clock * 0.5));
      look(
        close
          ? from.set(mix(-3.4, -2.6, e), mix(0.7, 1, e), mix(-3.4, -4.2, e))
          : from.set(mix(-1.4, -0.4, e), mix(1.5, 1.1, e), mix(6.6, 5.2, e)),
        close ? at.set(mix(0.3, 0, e), 0.1, 1) : at.set(0, 0.9, -10),
        set.wide ? 48 : 44,
        clock
      );
    } else if (view === 'credit') {
      earth.mesh.visible = !onWatch;
      if (onWatch && again !== 2) {
        // The pilot never went home. The lamp still turns behind them.
        gate.root.visible = true;
        shining = 1.1;
        turn = clock * 0.5 + 1;
      }
      if (again === 0) {
        // Every plate on it has been somewhere.
        sun.set(-0.5, 0.35, 0.79).normalize();
        gate.root.position.set(16, 5, 40);
        ship.rotation.set(0, 0, 0.04 * Math.sin(clock * 0.5));
        look(
          from.set(mix(-1.5, -0.7, u), mix(0.42, 0.62, u), mix(-1.9, 1.5, u)),
          at.set(mix(-0.2, 0.05, u), 0.05, mix(-0.9, 0.5, u)),
          36,
          clock,
          0.006
        );
      } else if (again === 1) {
        // The far side of dawn.
        ship.visible = false;
        earth.mesh.position.set(0, -930, -260);
        gate.root.position.set(0, 2, -34);
        sun.set(0.08, mix(-0.12, 0.09, e), -1).normalize();
        day.intensity = 0.6;
        look(from.set(0, 0.4, 6), at.set(0, 1.4, -12), set.wide ? 50 : 46, clock, 0.001);
      } else if (again === 2) {
        circuit.root.visible = true;
        earth.mesh.visible = ship.visible = false;
        circuit.draw(1.02, clock);
        const a = mix(-2.75, -2.25, u);
        look(from.set(Math.cos(a) * 43, 8, Math.sin(a) * 43), at.set(0, -2, 0), set.wide ? 50 : 42, clock, 0.002);
      } else {
        // Everybody who came along, and then only the one who brought them.
        const go = smooth(0.2, 1.05, u);
        earth.mesh.position.set(0, -940, -260);
        sun.set(-0.02, 0.1, -1).normalize();
        gate.root.position.set(2, 3.4, -26);
        if (onWatch) pilot.thrust(0.1, clock);
        else {
          ship.position.set(0, 0.3 * go, mix(0, -30, go ** 1.8));
          pilot.thrust(mix(0.5, 1, go), clock);
        }
        if (rays.length) swim(clock, 10, 6, -26, 4, 0.2, 5);
        look(from.set(0, 0.85, mix(4.4, 5, u)), at.set(0, 0.5, -6), 44, clock, 0.004);
      }
    } else ship.visible = false;

    // Whoever changed sides flies beside the pilot whenever there is an escort to fly in.
    const together = (view === 'dawn' && again % 3 !== 1) || (view === 'credit' && again === 3 && !onWatch);
    if (lark && together) {
      lark.visible = true;
      lark.position.set(mix(-7, -5.5, e), 2.8, mix(-13, -17, e));
      lark.rotation.set(0, 0, 0.05);
    }
    if (together || view === 'departure' || view === 'harbour')
      mates.forEach((mate, i) => {
        const side = i ? 1 : -1;
        mate.ship.visible = true;
        mate.ship.position.set(
          side * (2.4 + i * 0.5),
          -0.5 - i * 0.2,
          view === 'harbour' && again % 2 ? 2.6 + i : -2.4 - i * 1.2
        );
        mate.ship.rotation.set(0, 0, side * -0.06 + 0.04 * Math.sin(clock * 0.7 + i));
        mate.thrust(0.55, clock);
      });
    key.position.copy(sun).multiplyScalar(14);
    day.position.copy(sun);
    if (gate.root.visible) gate.light(turn, shining, camera);
  });
  const { dispose } = film;
  return {
    ...film,
    dispose() {
      earth.dispose();
      dispose();
    },
  };
}
