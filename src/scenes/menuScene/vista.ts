import { ambientTraffic } from '../shared/panorama';
import Phaser from 'phaser';
import { PARTICLE, PARTICLE_ATLAS } from '../../systems/effects/particleTextureFactory';
import { createMenuOrbit } from '../shared/orbit';
import { getBackgroundMotion } from '../../config/motionSettings';

/** Shooting stars cross the sky at random intervals in this range. */
const METEOR_INTERVAL_MS = { min: 2600, max: 6800 } as const;

export interface MenuVista {
  resize: () => void;
  update: (delta: number) => void;
  destroy: () => void;
}

function launchMeteor(scene: Phaser.Scene, width: number, height: number): void {
  const fromLeft = Math.random() < 0.5;
  const startX = fromLeft ? Phaser.Math.Between(-80, width * 0.4) : Phaser.Math.Between(width * 0.6, width + 80);
  const startY = Phaser.Math.Between(-40, height * 0.3);
  const angle = Phaser.Math.DegToRad(fromLeft ? Phaser.Math.Between(18, 34) : Phaser.Math.Between(146, 162));
  const travel = Phaser.Math.Between(260, 520);
  const meteor = scene.add
    .image(startX, startY, PARTICLE_ATLAS, PARTICLE.spark)
    .setBlendMode(Phaser.BlendModes.ADD)
    .setTint(0xdff6ff)
    .setRotation(angle)
    .setScale(3.2, 0.9)
    .setAlpha(0)
    .setDepth(1);
  scene.tweens.add({
    targets: meteor,
    x: startX + Math.cos(angle) * travel,
    y: startY + Math.sin(angle) * travel,
    alpha: { from: 0.95, to: 0 },
    duration: Phaser.Math.Between(650, 1100),
    ease: 'Quad.easeIn',
    onComplete: () => meteor.destroy(),
  });
}

/**
 * The menu's view out of the command deck: the rings of Lumen Gate and the odd
 * shooting star over the living backdrop. Meteors stop under reduced motion.
 */
export function createMenuVista(scene: Phaser.Scene): MenuVista {
  const orbit = createMenuOrbit(scene);
  const traffic = ambientTraffic(scene, 1, -1);

  let meteorTimer: Phaser.Time.TimerEvent | null = null;
  const scheduleMeteor = (): void => {
    meteorTimer = scene.time.delayedCall(Phaser.Math.Between(METEOR_INTERVAL_MS.min, METEOR_INTERVAL_MS.max), () => {
      if (getBackgroundMotion() === 'glide') launchMeteor(scene, scene.scale.width, scene.scale.height);
      scheduleMeteor();
    });
  };
  scheduleMeteor();

  return {
    resize() {
      orbit.resize();
      traffic(0);
    },
    update(delta) {
      orbit.update(delta);
      traffic(delta);
    },
    destroy() {
      meteorTimer?.remove();
    },
  };
}
