import type Phaser from 'phaser';
import { withCanvasTexture } from '@/utils/generatedTexture';

// The near side of the hold occludes the wheels and chassis behind the
// opening. Bake its armour once per visit in the selected engine colour.
export function cargoBay(scene: Phaser.Scene, colour: number) {
  const key = withCanvasTexture(
    scene,
    'surface-hold',
    148,
    70,
    (ctx) => {
      const trim = '#' + colour.toString(16).padStart(6, '0');
      const shell = new Path2D('M0 5 L26 0 H138 L146 11 V63 H49 L19 46 Z');
      const steel = ctx.createLinearGradient(0, 0, 0, 65);
      for (const [p, c] of [
        [0, '#1c2433'],
        [0.16, '#8894ac'],
        [0.24, '#354658'],
        [0.6, '#141e32'],
        [0.83, '#344358'],
        [1, '#080e19'],
      ] as const)
        steel.addColorStop(p, c);
      ctx.fillStyle = steel;
      ctx.fill(shell);
      ctx.strokeStyle = '#09101d';
      ctx.lineWidth = 2;
      ctx.stroke(shell);
      ctx.strokeStyle = '#9fb7cc';
      ctx.lineWidth = 1;
      ctx.stroke(new Path2D('M3 8 H135 L141 15 V59 H51'));
      ctx.fillStyle = '#0a1422';
      ctx.fill(new Path2D('M22 18 H124 L131 25 V50 H55 L30 37 Z'));
      ctx.strokeStyle = '#56637b';
      ctx.stroke(new Path2D('M25 42 L53 55 H134 V28'));
      for (let i = 0; i < 5; i++) {
        const x = 42 + i * 12;
        ctx.fillStyle = '#253449';
        ctx.fillRect(x, 27, 8, 14);
        ctx.fillStyle = '#56647b';
        ctx.fillRect(x, 27, 8, 2);
        ctx.fillStyle = trim;
        ctx.fillRect(x, 21, 9, 2);
      }
      ctx.fillStyle = '#b78445';
      ctx.fillRect(112, 25, 11, 20);
      for (let y = 26; y < 42; y += 6) {
        ctx.strokeStyle = '#161d2a';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(112, y);
        ctx.lineTo(123, y + 5);
        ctx.stroke();
      }
      ctx.fillStyle = '#e3edff';
      for (const x of [31, 65, 99, 131]) ctx.fillRect(x, 12, 2, 2);
    },
    3
  );
  return scene.add.image(0, 0, key).setOrigin(1, 0.5).setDepth(8.4);
}
