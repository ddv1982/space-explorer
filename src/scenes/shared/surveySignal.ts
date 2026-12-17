import type Phaser from 'phaser';
import { audioManager } from '@/systems/AudioManager';

// The same three lights and notes mark a station in combat and its echo in free flight.
export function surveySignal(scene: Phaser.Scene, depth: number) {
  const ink = scene.add.graphics().setDepth(depth).setVisible(false);
  let last = -1,
    painted = -1;
  function show(x: number, y: number, age: number, motion: boolean, trail = 0) {
    const beat = Math.floor(age / 0.21);
    if (beat !== last && beat >= 0 && beat < 3) audioManager.playDiscoveryNote([0, 7, 14][beat], 0.36);
    last = beat;
    ink.setPosition(x, y).setVisible(true);
    const lights = trail ? -1 : motion ? beat % 12 : 12;
    if (lights >= 0 && lights === painted) return;
    painted = lights;
    ink.clear();
    for (let i = 0; i < 3; i++) {
      const bright = !motion || (beat % 12 >= i && beat % 12 < i + 6);
      ink.fillStyle(0x041522, 0.8).fillRect((i - 1) * 10 - 4, -2, 8, 4);
      ink.fillStyle(0x84ffde, bright ? 1 : 0.36).fillRect((i - 1) * 10 - 3, -1, 6, 2);
    }
    if (!trail) return;
    const spread = motion ? Math.min(1, age * 0.55) : 1;
    for (let i = 0; i < 22; i++) {
      const t = i / 22;
      const length = trail * t;
      const dx = -length * 0.74,
        dy = length * 0.55;
      const alpha = (1 - t) * 0.8;
      ink.fillStyle(0x79eaff, alpha).fillCircle(dx, dy, 2.3);
      ink.fillStyle(0xffc583, alpha).fillCircle(dx, dy - length * t * spread, 2.3);
    }
  }
  return {
    show,
    hide() {
      ink.setVisible(false);
    },
  };
}
