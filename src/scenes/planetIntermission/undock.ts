import Phaser from 'phaser';
import { getLevelConfig } from '@/config/LevelsConfig';
import { getBackgroundMotion } from '@/config/motionSettings';
import type { ShipHullSpec } from '@/config/shipHulls';
import { radioSetting } from '@/config/story/chapters';
import { audioManager } from '@/systems/AudioManager';
import { ease, projectedSize } from '@/systems/flight/passage';
import { Starfield } from '@/systems/parallax/Starfield';
import { prefersReducedMotion } from '@/utils/device';
import { crossingView } from '../passage/view';
import type { approachShip } from '../passage/vista';
import { createSunlight, type createPlanet } from '../shared/orbit';
import type { hullDetail } from './hullDetail';

type Image = Phaser.GameObjects.Image;
interface Bay {
  x: number;
  y: number;
  unit: number;
  accent: number;
  level: number;
  hull: ShipHullSpec;
  grid: Phaser.GameObjects.Graphics;
  deck: Image | null;
  port: Image;
  ramp: Image;
  service: Image[];
  planet: ReturnType<typeof createPlanet>;
  pilot: ReturnType<typeof approachShip>;
  detail: ReturnType<typeof hullDetail>;
}

const DURATION_MS = 4800;
const lerp = Phaser.Math.Linear;

/** Track the ship off the pad, through the station mouth, and into open orbit. */
function departureShot(scene: Phaser.Scene, bay: Bay) {
  const { port, deck, ramp, pilot, grid, planet, unit } = bay;
  const light = createSunlight(scene, bay.accent, false);
  const stars = new Starfield(scene, bay.accent, -12);
  const drones = bay.service.map((drone) => ({ drone, offset: drone.y - bay.y, side: Math.sign(drone.x - bay.x) }));
  let lastWidth = 0,
    lastHeight = 0;
  let ignited = false;
  return (t: number, delta: number) => {
    const { width, height } = scene.scale;
    if (width !== lastWidth || height !== lastHeight) {
      stars.resize(width, height);
      lastWidth = width;
      lastHeight = height;
    }
    const span = Math.min(width, height);
    const track = ease(t / 0.36);
    const release = ease(t / 0.24);
    const lift = ease((t - 0.18) / 0.28);
    const fly = ease((t - 0.38) / 0.44);
    const climb = ease((t - 0.58) / 0.42);
    const x = lerp(bay.x, width * 0.5, track);
    const y = lerp(bay.y, height * 0.53, track);
    const size = lerp(unit, span * 0.88, track);
    grid.setAlpha(1 - release);
    stars.scroll(delta * (1 + fly * 11));

    // The distant world drifts to starboard as the near side of the hangar slips past.
    const diameter = lerp(size * 0.68, span * 1.12, fly);
    const px = lerp(x, width * 0.89, fly);
    const py = lerp(y - size * 0.14, height * 0.56, fly);
    planet?.(px, py, diameter, 0xadc7df, 1, delta);
    light.update(px, py, diameter, 0.95 * lift);
    const arch = projectedSize(size * 1.14, Math.max(width, height) * 2.8, fly);
    port
      .setPosition(x, y - size * 0.07)
      .setDisplaySize(arch, arch)
      .setAlpha(1 - ease((fly - 0.75) / 0.25));
    const pad = ((size * 8) / 7) * (1 + fly);
    deck?.setPosition(x, y + height * fly).setDisplaySize(pad, pad);
    ramp
      .setPosition(x, y + size * 0.29 + height * fly)
      .setDisplaySize(size * 0.74, size * 0.2)
      .setAlpha((0.46 + lift * 0.4) * (1 - fly));
    for (const { drone, offset, side } of drones) {
      drone
        .setPosition(x + side * size * (0.34 + release * 0.42), y + offset + size * release * 0.13)
        .setAlpha(1 - release * release);
    }
    if (t >= 0.24 && !ignited) {
      ignited = true;
      audioManager.playSfx('undock');
    }
    const bank = -Math.sin(climb * Math.PI);
    const shipWidth = lerp(unit * 0.68, Math.min(span * 0.52, 405), track);
    pilot.place(
      x - width * climb * 0.18,
      y + size * (0.115 - 0.1 * lift) - height * climb * 0.27,
      projectedSize(shipWidth, span * 0.055, ease((t - 0.48) / 0.52)),
      bank,
      lift * (0.42 + 0.65 * fly),
      1 - ease((t - 0.89) / 0.11)
    );
    bay.detail?.sync(false);
  };
}

export function undock(scene: Phaser.Scene, bay: Bay, onComplete: () => void) {
  const short = prefersReducedMotion() || getBackgroundMotion() === 'still' || radioSetting.get() === 'off';
  const draw = short ? undefined : departureShot(scene, bay);
  const shade = scene.add.graphics().setDepth(20);
  let elapsed = 0,
    paused = false,
    done = false;
  let view: ReturnType<typeof crossingView> | undefined;
  function finish() {
    if (done || paused) return;
    done = true;
    view?.destroy();
    view = undefined;
    onComplete();
  }
  return {
    update(delta: number) {
      if (done || paused) return;
      const step = Math.min(delta, 100);
      elapsed += step;
      const t = Math.min(1, elapsed / (short ? 500 : DURATION_MS));
      if (draw) {
        if (!view) {
          view = crossingView(
            getLevelConfig(bay.level + 1).name,
            'Skip undocking',
            finish,
            (active) => {
              paused = active;
              audioManager.setPaused('gameplay', active);
            },
            undefined,
            bay.hull.name + '   /   UNDOCKING'
          );
          audioManager.playDiscoveryNote(5, 0.6);
        }
        draw(t, step);
        view.progress(t);
      } else {
        bay.pilot.image.setAlpha(1 - ease(t));
        bay.detail?.sync(false);
      }
      const fade = short ? ease(t) : ease((t - 0.9) / 0.1);
      if (fade > 0) shade.clear().fillStyle(0x010514, fade).fillRect(0, 0, scene.scale.width, scene.scale.height);
      if (t >= 1) finish();
    },
    destroy() {
      view?.destroy();
      if (paused) audioManager.setPaused('gameplay', false);
    },
  };
}
