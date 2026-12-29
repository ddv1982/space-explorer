import Phaser from 'phaser';
import { getLevelConfig } from '@/config/LevelsConfig';
import { getBackgroundMotion } from '@/config/motionSettings';
import type { ShipHullSpec } from '@/config/shipHulls';
import { radioSetting } from '@/config/story/chapters';
import { audioManager } from '@/systems/AudioManager';
import { ease, projectedSize } from '@/systems/flight/passage';
import { prefersReducedMotion } from '@/utils/device';
import { crossingView } from '../passage/view';
import type { approachShip } from '../passage/vista';
import { createSunlight, type createPlanet } from '../shared/orbit';
import { createTransfer, transferBeat, transferSeconds } from '../transfer';

type Image = Phaser.GameObjects.Image;
interface Bay {
  x: number;
  y: number;
  unit: number;
  accent: number;
  level: number;
  seed: number;
  hull: ShipHullSpec;
  grid: Phaser.GameObjects.Graphics;
  backdrop: Phaser.GameObjects.Layer;
  fittings: Image;
  deck: Image | null;
  port: Image;
  ramp: Image;
  service: Image[];
  planet: ReturnType<typeof createPlanet>;
  pilot: ReturnType<typeof approachShip>;
}

const BAY_SECONDS = 5;
const DURATION_MS = (BAY_SECONDS + transferSeconds) * 1000;
const lerp = Phaser.Math.Linear;

/** Track the ship off the pad, through the station mouth, and into open orbit. */
function departureShot(scene: Phaser.Scene, bay: Bay) {
  const { port, deck, ramp, pilot, grid, planet, fittings } = bay;
  const transfer = createTransfer(scene, bay.level, bay.level + 1, bay.seed, true);
  const light = createSunlight(scene, bay.accent, false);
  const { width: w, height: h } = scene.scale;
  const drones = bay.service.map((drone) => ({
    drone,
    offset: (drone.y - bay.y) / bay.unit,
    side: Math.sign(drone.x - bay.x),
  }));
  const fitWidth = fittings.displayWidth / (bay.unit * 0.68),
    fitHeight = fittings.displayHeight / (bay.unit * 0.68);
  const rampAlpha = ramp.alpha;
  let ignited = false;
  return (t: number, delta: number) => {
    const { width, height } = scene.scale;
    const side = transfer(t * 2 - 1, delta);
    const span = Math.min(width, height);
    const unit = (bay.unit * span) / Math.min(w, h);
    const track = ease(t / 0.28);
    const release = ease(t / 0.22);
    const lift = ease((t - 0.12) / 0.18);
    const fly = ease((t - 0.25) / 0.23);
    const climb = ease((t - 0.29) / 0.44);
    const settle = ease((t - 0.68) / 0.28);
    // The refit slot and backdrop belong to the old layout after rotation.
    const rotated = width > height !== w > h;
    const x = rotated ? width / 2 : width * lerp(bay.x / w, 0.5, track);
    const y = height * lerp(rotated ? 0.5 : bay.y / h, 0.53, track);
    const size = lerp(unit, span * 0.88, track);
    grid.setAlpha(rotated ? 0 : 1 - release);
    bay.backdrop.setAlpha(rotated ? 0 : 1 - release);

    const recede = ease((t - 0.25) * 4);
    const diameter = size * (0.68 - recede * 0.58);
    const px = lerp(x, width * 0.97, recede);
    const py = lerp(y - size * 0.14, height * 0.62, recede);
    const local = 1 - ease((t - 0.41) / 0.09);
    planet?.(px, py, diameter, 0xadc7df, local, delta);
    light.update(px, py, diameter, 0.95 * lift * local);
    const arch = projectedSize(size * 1.14, Math.max(width, height) * 2.8, fly);
    port
      .setPosition(x, y - size * 0.07)
      .setDisplaySize(arch, arch)
      .setAlpha(1 - ease((fly - 0.75) / 0.25));
    const pad = ((size * 8) / 7) * (1 + fly);
    deck
      ?.setPosition(x, y + height * fly)
      .setDisplaySize(pad, pad)
      .setAlpha(1 - fly);
    ramp
      .setPosition(x, y + size * 0.29 + height * fly)
      .setDisplaySize(size * 0.74, size * 0.2)
      .setAlpha(lerp(rampAlpha, 0.86, lift) * (1 - fly));
    for (const { drone, offset, side } of drones) {
      drone
        .setPosition(x + side * size * (0.34 + release * 0.42), y + unit * offset + size * release * 0.13)
        .setDisplaySize(unit * 0.072, unit * 0.09)
        .setAlpha(1 - release * release);
    }
    if (t >= 0.25 && !ignited) {
      ignited = true;
      audioManager.flight.play('launch');
    }
    const turn = Math.sin(Math.PI * ease((t - 0.72) / 0.23));
    const bank = side * (0.64 * turn - Math.sin(climb * Math.PI));
    const shipWidth = projectedSize(lerp(unit * 0.68, Math.min(span * 0.52, 405), track), span * 0.18, climb);
    pilot.place(
      x + span * bank * 0.12,
      lerp(y + size * (0.115 - 0.1 * lift) - height * climb * 0.12, height - 80, settle),
      lerp(shipWidth, 58, settle),
      bank,
      lift * (0.42 + 0.65 * fly - settle * 0.72 - 0.22 * turn)
    );
    fittings
      .setPosition(pilot.image.x, pilot.image.y)
      .setDisplaySize(shipWidth * fitWidth, shipWidth * fitHeight)
      .setAlpha(1 - lift);
  };
}

export function undock(scene: Phaser.Scene, bay: Bay, onComplete: () => void) {
  const short = prefersReducedMotion() || getBackgroundMotion() === 'still' || radioSetting.get() === 'off';
  const draw = short ? undefined : departureShot(scene, bay);
  if (draw) {
    draw(0, 0);
    audioManager.flight.play('release');
  }
  const shade = short ? scene.add.graphics().setDepth(20) : null;
  const duration = short ? 500 : DURATION_MS;
  const destination = getLevelConfig(bay.level + 1);
  const departure = 'Leaving ' + getLevelConfig(bay.level).planetName;
  let elapsed = 0,
    paused = false,
    done = false,
    width = 0,
    height = 0;
  let view: ReturnType<typeof crossingView> | undefined;
  function destroy() {
    if (done) return;
    done = true;
    audioManager.flight.stop();
    view?.destroy();
    if (paused) audioManager.setPaused('gameplay', false);
  }
  function finish() {
    if (done || paused) return;
    destroy();
    onComplete();
  }
  return {
    update(delta: number) {
      if (done || !scene.scale.width || !scene.scale.height || globalThis.document?.hidden) return;
      if (paused && width === scene.scale.width && height === scene.scale.height) return;
      ({ width, height } = scene.scale);
      const step = paused ? 0 : Math.min(delta, 100);
      elapsed += step;
      const t = elapsed >= duration - 1e-7 ? 1 : elapsed / duration;
      if (draw) {
        view ??= crossingView(
          destination.planetName,
          'Skip undocking',
          finish,
          (active) => {
            if (done) return;
            scene.input.keyboard?.resetKeys();
            paused = active;
            audioManager.setPaused('gameplay', active);
          },
          undefined,
          bay.hull.name + '   /   UNDOCKING'
        );
        const seconds = elapsed / 1000;
        const beat =
          seconds < BAY_SECONDS ? (0.5 * seconds) / BAY_SECONDS : 0.5 + 0.5 * transferBeat(seconds - BAY_SECONDS);
        draw(beat, step);
        view.say(beat < 0.5 ? departure : beat < 0.75 ? 'Open space' : destination.name, '');
        view.progress(t);
      } else {
        bay.pilot.image.setAlpha(1 - ease(t));
        shade?.clear().fillStyle(0x010514, ease(t)).fillRect(0, 0, width, height);
      }
      if (t >= 1) finish();
    },
    destroy,
  };
}
