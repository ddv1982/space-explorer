import type { Boss } from '@/entities/enemies/Boss';
import type Phaser from 'phaser';
import { MECHANISMS } from '@/config/shipyardSprites';
import { FRAGMENT_DEPTH } from '@/utils/drawOrder';
import { PART } from '@/entities/enemies/boss/hull';

const LIFE = 760;
/** A capital ship takes this long to reach the ground. */
export const SINK_MS = 2300;
const CAPACITY = 18;

/** Hot, solid pieces of the same machinery used by the live hulls. No physics bodies or timers. */
export class HullFragments {
  private cursor = 0;
  private readonly pieces;

  constructor(scene: Phaser.Scene) {
    this.pieces = Array.from({ length: CAPACITY }, () => ({
      image: scene.add.image(0, 0, 'mechanisms', '0').setDepth(FRAGMENT_DEPTH).setVisible(false),
      age: LIFE,
      life: LIFE,
      wait: 0,
      sinking: false,
      vx: 0,
      vy: 0,
      spin: 0,
      scale: 0,
      ignite: 0,
      hull: false,
    }));
  }

  /** One part of a capital ship lets go, burns and falls away below the fight. */
  shed(boss: Boss, part: number, wait = 0) {
    const piece = this.next();
    const side = part === PART.drive ? -1 : part === PART.battery ? 1 : 0;
    const life = side ? SINK_MS * 0.82 : SINK_MS;
    Object.assign(piece, {
      age: 0,
      life,
      wait,
      sinking: true,
      hull: true,
      scale: boss.hullScale,
      vx: side * 46,
      vy: side ? 34 : 22,
      spin: side ? side * 0.5 : 0.12,
      ignite: wait + 60,
    });
    piece.image
      .setTexture(boss.texture.key, String(part))
      .setDepth(side ? 2.93 : 2.95)
      .setScale(boss.hullScale)
      .setPosition(boss.x, boss.y)
      .setRotation(boss.rotation)
      .setAlpha(1)
      .setVisible(true)
      .setTint(0xffffff);
  }

  private next() {
    // Sparks and scrap give way. A falling hull part always reaches the ground.
    let piece = this.pieces[this.cursor];
    for (let i = 0; i < CAPACITY; i++) {
      piece = this.pieces[this.cursor];
      this.cursor = (this.cursor + 1) % CAPACITY;
      if (!piece.sinking || piece.age >= piece.life) break;
    }
    return Object.assign(piece, { life: LIFE, wait: 0, sinking: false });
  }

  /** Cut the current phase in two on its existing sheet. The halves have no Arcade bodies. */
  splitHull(boss: Boss) {
    if (boss.capital) {
      if (!boss.driveLost) this.shed(boss, PART.drive, 120);
      if (!boss.batteryLost) this.shed(boss, PART.battery, 420);
      this.shed(boss, PART.core);
      return;
    }
    const { texture, frame, hullScale } = boss;
    const half = frame.cutWidth / 2;
    for (const side of [-1, 1]) {
      const key = side < 0 ? 'port' : 'starboard';
      if (!texture.has(key)) {
        const cut = texture.add(key, 0, side < 0 ? 0 : half, 0, half, frame.cutHeight)!;
        cut.setTrim(44, 56, 0, 0, 44, 56);
      }
      const piece = this.next();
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
      const piece = this.next();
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
        .setDepth(FRAGMENT_DEPTH)
        .setPosition(x + side * spread * (split ? 5 : 3), y)
        .setRotation(angle)
        .setVisible(true)
        .setScale(piece.scale)
        .setAlpha(1)
        .setTint(0xffcc89);
    }
  }

  update(
    delta: number,
    ignite: (x: number, y: number) => void,
    land: (x: number, y: number, size: number) => void = () => {},
    burn = land
  ) {
    for (const piece of this.pieces) {
      if (piece.age >= piece.life) continue;
      const { image } = piece;
      piece.age += delta;
      if (piece.age >= piece.life) {
        image.setVisible(false);
        if (piece.sinking) land(image.x, image.y, piece.scale);
        continue;
      }
      if (piece.sinking) {
        this.sink(piece, delta, burn);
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

  private sink(piece: (typeof this.pieces)[number], delta: number, burn: (x: number, y: number, size: number) => void) {
    const { image } = piece;
    const fall = Math.max(0, (piece.age - piece.wait) / (piece.life - piece.wait));
    const speed = (delta / 1000) * Math.min(1, fall * 5);
    image.x += piece.vx * speed;
    image.y += piece.vy * speed;
    image.rotation += piece.spin * speed;
    // Distance shrinks and darkens it. The fire stays bright.
    image.setScale(piece.scale * (1 - 0.6 * fall * fall));
    const cool = Math.round(255 - 165 * fall);
    image.setTint((cool << 16) | (Math.round(cool * (1 - 0.35 * fall)) << 8) | Math.round(cool * (1 - 0.42 * fall)));
    if (piece.age < piece.ignite) return;
    piece.ignite = piece.age + 95 + 90 * fall;
    const turn = piece.age * 0.0171;
    const reach = image.scale * (piece.vx ? 9 : 14);
    const root = piece.vx ? Math.sign(piece.vx) * image.scale * 20 : 0;
    burn(image.x + root + Math.cos(turn * 7) * reach, image.y + Math.sin(turn * 11) * reach, image.scale);
  }

  destroy() {
    for (const piece of this.pieces) piece.image.destroy();
  }
}
