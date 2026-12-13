import type { Boss } from '@/entities/enemies/Boss';
import type Phaser from 'phaser';
import { MECHANISMS } from '@/config/shipyardSprites';
import { MINE_DEPTH } from '@/utils/drawOrder';

const LIFE = 760;
const CAPACITY = 18;

/** Hot, solid pieces of the same machinery used by the live hulls. No physics bodies or timers. */
export class HullFragments {
  private cursor = 0;
  private readonly pieces;

  constructor(scene: Phaser.Scene) {
    this.pieces = Array.from({ length: CAPACITY }, () => ({
      image: scene.add
        .image(0, 0, 'mechanisms', '0')
        .setDepth(MINE_DEPTH - 0.01)
        .setVisible(false),
      age: LIFE,
      vx: 0,
      vy: 0,
      spin: 0,
      scale: 0,
      ignite: 0,
      hull: false,
    }));
  }

  /** Cut the current phase in two on its existing sheet. The halves have no Arcade bodies. */
  splitHull(boss: Boss) {
    const { texture, frame, hullScale } = boss;
    const half = frame.cutWidth / 2;
    for (const side of [-1, 1]) {
      const key = side < 0 ? 'port' : 'starboard';
      if (!texture.has(key)) {
        const cut = texture.add(key, 0, side < 0 ? 0 : half, 0, half, frame.cutHeight)!;
        cut.setTrim(44, 56, 0, 0, 44, 56);
      }
      const piece = this.pieces[this.cursor];
      this.cursor = (this.cursor + 1) % CAPACITY;
      piece.hull = true;
      piece.age = 0;
      piece.scale = hullScale;
      piece.vx = side * 78;
      piece.vy = side * 29;
      piece.spin = side * 1.35;
      piece.ignite = side < 0 ? 165 : 340;
      piece.image
        .setTexture(texture.key, key)
        .setDepth(2.94)
        .setScale(hullScale)
        .setPosition(boss.x + side * 22 * hullScale, boss.y)
        .setAlpha(1)
        .setRotation(0)
        .setVisible(true)
        .setTint(0xffcc88);
    }
  }

  scatter(x: number, y: number, count: number, spread: number, split: boolean) {
    for (let i = 0; i < count; i++) {
      const piece = this.pieces[this.cursor];
      this.cursor = (this.cursor + 1) % CAPACITY;
      const side = i % 2 === 0 ? -1 : 1;
      const angle = split ? 0 : Math.sin(i * 2.39 + 0.31) * 1.23;
      const speed = (85 + ((i * 79) % 140)) * spread;
      piece.age = 0;
      piece.vx = side * Math.cos(angle) * speed;
      piece.vy = Math.sin(angle) * speed - 24;
      piece.spin = side * (2.5 + (i % 5));
      piece.scale = split ? 0.48 : (0.21 + (i % 4) * 0.078) * spread;
      piece.hull = false;
      piece.ignite = count >= 6 && (i === 1 || i === 4 || i === 8) ? 105 + Math.abs(piece.spin) * 32 : 0;
      piece.image
        .setTexture('mechanisms', String(split ? 1 : i % MECHANISMS.length))
        .setDepth(MINE_DEPTH - 0.01)
        .setPosition(x + side * spread * (split ? 5 : 3), y)
        .setRotation(angle)
        .setVisible(true)
        .setScale(piece.scale)
        .setAlpha(1)
        .setTint(0xffcc89);
    }
  }

  update(delta: number, ignite: (x: number, y: number) => void) {
    for (const piece of this.pieces) {
      if (piece.age >= LIFE) continue;
      const { image } = piece;
      piece.age += delta;
      if (piece.age >= LIFE) {
        image.setVisible(false);
        continue;
      }
      const t = piece.age / LIFE;
      image.x += (piece.vx * delta) / 1000;
      image.y += (piece.vy * delta) / 1000;
      image.rotation += (piece.spin * delta) / 1000;
      if (piece.hull) {
        image
          .setScale(piece.scale * (1 - 0.45 * t))
          .setTint(t < 0.24 ? 0xffc28b : 0x984e3a)
          .setAlpha(1 - t);
      } else
        image
          .setScale(piece.scale * (0.34 + 0.66 * Math.abs(Math.cos(image.rotation))), piece.scale)
          .setTint(t < 0.24 ? 0xffcc89 : 0x9ca9bb)
          .setAlpha(1 - t * t);
      if (piece.ignite && piece.age > piece.ignite) {
        piece.ignite = 0;
        ignite(image.x, image.y);
      }
    }
  }

  destroy() {
    for (const piece of this.pieces) piece.image.destroy();
  }
}
