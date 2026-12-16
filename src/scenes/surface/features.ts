import type Phaser from 'phaser';
import { radioSetting } from '@/config/story/chapters';
import { trails } from '@/config/trails';
import type { Surface } from '@/config/surfaces';
import type { ShipHullId } from '@/config/shipHulls';
import { audioManager } from '@/systems/AudioManager';
import { generateEffectsParticleTextures, PARTICLE_ATLAS, PARTICLE } from '@/systems/effects/particleTextureFactory';
import { ease } from '@/systems/flight/passage';
import { h } from '@/ui/dom';
import { dialogue, receiver } from '../cinematics/radio';
import { approachShip } from '../passage/vista';
import { ambient } from './ambient';
import { phenomena } from './phenomena';
import { daylight } from './light';
import { key } from './key';
import { capture } from './panels';

export type AtlasFeature = 'origin' | 'home' | 'echo' | 'replay';

export function finale(
  scene: Phaser.Scene,
  layer: HTMLElement,
  world: Surface,
  hull: ShipHullId,
  still: boolean,
  finish: () => void
) {
  generateEffectsParticleTextures(scene);
  const sky = daylight(scene, world),
    show = phenomena(scene, world),
    life = ambient(scene, world);
  const ship = approachShip(scene, hull);
  layer.append(capture(scene, world.title, 'field__capture'));
  let t = 0,
    next = 0;
  return (dt: number, title: HTMLElement) => {
    t += dt;
    const u = still ? 0.5 : t / 14;
    const { width: w, height: h } = scene.scale;
    const light = sky(still ? 9 : 4 + u * 5, 0, 1.04, still ? 0 : t, undefined, 1);
    const resonance = show(still ? 0 : t, still ? 7 : t, 0);
    life(light, 0, resonance, false);
    ship.place(w * (0.48 + 0.12 * u), h * (0.8 - 0.4 * u), Math.min(w, h) * (0.22 - 0.17 * u), 0, 0.38);
    title.hidden = t > 4;
    if (next < 7 && t >= next * 1.6) audioManager.playDiscoveryNote(world.chord[next++ % 3], 0.3);
    if (t >= 14) finish();
  };
}

// An untimed signal flight. Intercept three echoes of the same transmission.
// Choosing another light plays its note and leaves the target available.
export function missingDay(
  scene: Phaser.Scene,
  layer: HTMLElement,
  world: Surface,
  hull: ShipHullId,
  still: boolean,
  finish: () => void
) {
  generateEffectsParticleTextures(scene);
  const sky = daylight(scene, world),
    ship = approachShip(scene, hull),
    echo = approachShip(scene, 'oriole');
  const lamps = Array.from({ length: 14 }, () =>
    scene.add.image(0, 0, PARTICLE_ATLAS, PARTICLE.flare).setBlendMode(1).setDepth(2)
  );
  const labels = ['Low', 'Middle', 'High'],
    path = [2, 0, 1];
  const text = h('p', { role: 'status' });
  const radio = receiver();
  const script = dialogue(['trailSignal', 'trailAnswer'], 15, (id) => {
    if (radioSetting.get() !== 'off') radio.speak(id);
  });
  let step = 0,
    x = 1,
    dest = 1,
    t = 0,
    flight = 0;
  const controls = h('div', { className: 'echo__flight' }, text);
  function message() {
    text.textContent =
      'Solenne · 260 m east   /   ' +
      (step + 1) +
      ' of 3   ·   Follow the ' +
      labels[path[step]].toLowerCase() +
      ' echo.';
  }
  function choose(i: number) {
    if (step === path.length) return;
    dest = i;
    audioManager.playDiscoveryNote(world.chord[i], 0.45);
    if (i !== path[step]) {
      text.textContent = 'A faint reply. Try the ' + labels[path[step]].toLowerCase() + ' light.';
      return;
    }
    step++;
    if (step === path.length) {
      controls.hidden = true;
      return;
    }
    message();
  }
  message();
  labels.forEach((name, i) => controls.append(key(name, () => choose(i))));
  layer.append(controls, radio.node);
  return (dt: number, title: HTMLElement) => {
    t += dt;
    if (step === path.length) {
      flight += dt;
      script.update(dt);
    }
    const u = script.progress;
    const { width: w, height: h } = scene.scale,
      span = Math.min(w, h);
    const motion = still ? 0 : t;
    title.hidden = flight > 0;
    sky(still ? 6 : 5 + 3 * u, 2600, 1.05, motion, undefined, 1);
    x = still ? dest : x + (dest - x) * Math.min(1, dt * 4);
    lamps.forEach((lamp, i) => {
      const lane = i % 3,
        selected = lane === path[step],
        size = span * (selected ? 0.18 : 0.08);
      const spread = (lane - 1) * 0.27,
        drift = (motion * 0.16 + i * 0.383) % 1;
      lamp
        .setPosition(w * (0.5 + spread * (0.55 + drift)), h * (0.34 + drift * 0.29))
        .setDisplaySize(size, size * 0.6)
        .setTint(selected ? 0xffdd85 : 0x90dfff)
        .setAlpha((0.38 + 0.53 * Math.sin(Math.PI * drift)) * (1 - u));
    });
    const p = still ? 0.5 : ease(u * 2);
    ship.place(w * (0.5 + (x - 1) * 0.25 - 0.12 * p), h * (0.7 - 0.16 * p), span * 0.19, (dest - x) * 0.4, 0.4);
    echo.place(
      w * (0.62 + 0.04 * (1 - p)),
      h * (0.36 + 0.18 * p),
      span * (0.05 + 0.14 * p),
      0,
      0.4,
      flight > 0 ? p : 0
    );
    if (u === 1) finish();
  };
}

export function celebration(world: Surface) {
  return trails[world.event].spectacle;
}
