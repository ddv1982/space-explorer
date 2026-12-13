import Phaser from 'phaser';
import type { Sector } from '@/scenes/gameScene/gameplaySession';
import type { Bullet } from '@/entities/Bullet';
import type { EnemyBullet } from '@/entities/EnemyBullet';
import type { EnemyBase } from '@/entities/enemies/EnemyBase';
import { getPlayerState, updatePlayerState, collectShield } from '../PlayerState';
import { PARTICLE_ATLAS, PARTICLE } from '../effects/particleTextureFactory';
import { createShipLabel } from '../effects/ephemeralOverlayTweens';

interface Point {
  x: number;
  y: number;
}
export function near(a: Point, b: Point, r: number) {
  return (a.x - b.x) ** 2 + (a.y - b.y) ** 2 < r * r;
}

export function damage(s: Sector, ship: EnemyBase, amount: number) {
  ship.takeDamage(amount);
  if (!ship.active) s.effectsManager.createEnemyExplosion(ship.x, ship.y, ship.enemyType, 1);
}

export function shield(s: Sector) {
  if (!collectShield(s.player)) return false;
  s.effectsManager.createShieldImpact(s.player.x, s.player.y);
  return true;
}

const scenery = [
  ['aurora', 'aurora', '__BASE', 0x52ffcf, 92],
  ['ice', 'transit', '3', 0x85eaff, 42],
  ['vent', 'transit', '4', 0xff7846, 43],
  ['rotor', 'mechanisms', '4', 0xffd995, 36],
  ['prism', 'transit', '3', 0xfe88ff, 42],
  ['wreck', 'frontier', '1', 0xffba7b, 48],
  ['storm', 'storm', '__BASE', 0x88beff, 95],
  ['shadow', PARTICLE_ATLAS, PARTICLE.glow, 0x01031b, 98],
  ['nest', 'frontier', '2', 0xff805f, 49],
  null, // Eventide uses the distant lens.
  ['ruin', 'frontier', '1', 0xffb051, 60],
  ['mirror', 'transit', '3', 0x66dfff, 54],
  ['calf', 'passage', '3', 0x61ffdc, 89],
  ['sail', 'frontier', '0', 0xffca71, 57],
] as const;
const leviathan = ['leviathan', 'passage', '3', 0x77ffe5, 80] as const;
type Site = NonNullable<(typeof scenery)[number]> | typeof leviathan;

function bend(shots: Bullet[], incoming: EnemyBullet[], center: Point, r: number, dt: number, gravity: boolean) {
  for (const group of [shots, incoming])
    for (const b of group) {
      if (!b.active || !near(b, center, r)) continue;
      const v = b.body!.velocity;
      const dx = center.x - b.x;
      const force = gravity ? Math.max(-290, Math.min(290, dx * 3)) : (dx > 0 ? -1 : 1) * 1800;
      const vx = Math.max(-300, Math.min(300, v.x + force * dt * 0.001));
      b.setVelocityX(vx).setRotation(Math.atan2(-vx, v.y) + (group === shots ? Math.PI : 0));
    }
}

export function leviathanSector(level: number) {
  return level === 5 || level === 7 || level === 9 || level === 13 || level === 14;
}

/** A single local interaction, visible before it can affect the player. All motion is world-space. */
export class Terrain {
  private object: Phaser.GameObjects.Image;
  private light: Phaser.GameObjects.Image;
  private blades: Phaser.GameObjects.Image[] = [];
  private clamp?: Phaser.GameObjects.Image;
  private freed = 0;
  private vent?: Phaser.GameObjects.Image;
  private site?: Site;
  private pass = 0;
  private elapsed = 0;
  private hp = 0;
  private velocity = 0;
  private startled = 0;
  private pulse = 0;
  private ride = 0;
  private push = 0;
  private bearing = 0;
  constructor(
    private s: Sector,
    private level: number
  ) {
    const { scene } = s;
    if (level === 13) {
      this.freed = getPlayerState(scene.registry).freed ?? 0;
      this.clamp = scene.add.image(0, 0, 'mechanisms', '0').setDepth(1.81).setTint(0xff7846).setVisible(false);
    }
    if (level === 3)
      this.vent = scene.add
        .image(0, 0, 'eruption')
        .setBlendMode(Phaser.BlendModes.ADD)
        .setVisible(false)
        .setDepth(1.75)
        .setOrigin(0.5, 0.8);
    if (level === 4)
      this.blades = [0, 1].map(() =>
        scene.add.image(0, 0, 'mechanisms', '2').setDisplaySize(116, 44).setDepth(1.65).setVisible(false)
      );
    this.object = scene.add.image(0, 0, 'transit', '0').setDepth(1.7).setVisible(false);
    this.light = scene.add.image(0, 0, PARTICLE_ATLAS, PARTICLE.glow).setDepth(1.6).setVisible(false);
  }
  clear() {
    if (!this.site) return;
    this.vent?.setVisible(false);
    this.object.setVisible(false);
    this.light.setVisible(false);
    for (const blade of this.blades) blade.setVisible(false);
    this.s.enemyPool.masked = false;
    this.clamp?.setVisible(false);
    this.site = undefined;
  }
  update(dt: number, ships: EnemyBase[], shots: Bullet[], incoming: EnemyBullet[]) {
    // The lens that bends starlight is the same mass that curves shots. Never spawn a second one.
    if (this.level === 10) {
      const lens = this.s.parallax.optics?.lens;
      if (lens) bend(shots, incoming, lens, lens.displayWidth * 0.34, dt, true);
      return;
    }
    if (!this.site) this.approach();
    if (!this.site) return;
    const t = (this.elapsed += dt) * 0.001;
    if (t >= 10 || (this.startled && this.elapsed - this.startled >= 800)) return this.clear();
    const r = this.position(this.site, t);
    if (this.startled || t < 0.75 || t > 9.25) {
      this.vent?.setVisible(false);
      this.s.enemyPool.masked = false;
      return;
    }
    this.interact(this.site[0], r, dt, ships, shots, incoming);
  }

  private approach() {
    const { landmarks } = this.s.landscape;
    const point = landmarks[this.pass];
    if (point && this.s.levelManager.travelSeconds >= point.site.start + (this.level === 8 ? -2 : 2)) {
      this.pass++;
      this.site =
        this.pass === 2 && this.level < 10 && leviathanSector(this.level) ? leviathan : scenery[this.level - 1]!;

      this.elapsed = this.push = this.ride = this.velocity = this.startled = 0;
      this.bearing = point.bearing * (this.s.parallax.sky.mirrored ? -1 : 1);
      const [kind, key, frame, color] = this.site;
      this.pulse = kind === 'mirror' ? 0 : 1900;
      this.hp = kind === 'calf' ? 20 : kind === 'nest' || this.level > 10 ? 10 : 5;
      if (kind === 'calf' && this.freed & (1 << (this.pass - 1))) this.hp = 0;
      const fallback = key === 'passage' && !this.s.scene.textures.exists(key);
      const emission = kind === 'aurora' || kind === 'storm';
      this.object
        .setVisible(true)
        .setTexture(fallback ? 'transit' : key, fallback ? '0' : frame)
        .setRotation(0)
        .setBlendMode(emission ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL)
        .setFlipX(kind === 'leviathan' && this.bearing < 0)
        .setDepth(emission ? -8 : 1.7)
        .setTint(kind === 'shadow' || kind === 'prism' ? color : this.s.parallax.sky.tint);
      this.light.setVisible(true).setTint(color);
    }
  }

  private position([kind, , , , radius]: Site, t: number) {
    const { width, height } = this.s.scene.scale;
    const progress = t * 0.1;
    const side = Math.sign(this.bearing);
    const air = kind === 'aurora' || kind === 'storm';
    const scale = Math.min(1, width / 460);
    const r = radius * (air ? 1 : Math.max(0.75, scale) * (0.78 + progress * 0.36));
    // Cross the flight plane with the same bearing and direction as the passing structures.
    const x = width * 0.5 + this.bearing * Math.min(width, 1000) * (1.12 - progress * 1.75);
    const y = height * (progress * 1.2 - 0.1) - this.push - (this.startled ? (this.elapsed - this.startled) * 0.26 : 0);
    const obj = this.object.setPosition(x, y);
    const fade = Math.min(1, t, 10 - t, this.startled ? 1 - (this.elapsed - this.startled) / 800 : 1);
    if (kind === 'shadow') {
      obj.setAlpha(0.96 * fade);
      // A passing structure shields the side facing away from the sector sun.
      const { landmarks, sun } = this.s.landscape;
      const station = landmarks[this.pass - 1];
      const dir = Math.atan2(station.y - sun.y, station.x - sun.x);
      const length = r * 1.5;
      obj
        .setPosition(station.x + length * Math.cos(dir), station.y + length * Math.sin(dir))
        .setRotation(dir)
        .setDisplaySize(5 * r, 3 * r);
      this.light
        .setPosition(station.x, station.y)
        .setDisplaySize(3 * r, 3 * r)
        .setAlpha(0.8 * fade);
      return r;
    }
    const span = air ? Math.min(width * 1.35, 840) : kind === 'leviathan' ? r * 3 : r * 2.7;
    obj.setDisplaySize(span, (span * obj.frame.cutHeight) / obj.frame.cutWidth);
    const angle = t * 1.1;

    if (kind === 'rotor') {
      obj.setRotation(angle);
      for (let i = 0; i < this.blades.length; i++) {
        const a = angle + i * Math.PI;
        this.blades[i]
          .setVisible(true)
          .setAlpha(0.96 * fade)
          .setDisplaySize(3.2 * r, 1.2 * r)
          .setPosition(x + Math.cos(a) * r * 1.42, y + Math.sin(a) * r * 1.42)
          .setRotation(a);
      }
    } else if (kind === 'leviathan' || kind === 'calf') {
      obj.setRotation(side * 0.34 + 0.13 * Math.sin(t * 1.7));
    } else if (air) obj.setRotation(side * -0.32);
    else if (kind !== 'vent') obj.setRotation(side * (t * 0.1 - 0.6));
    if (this.clamp) {
      this.clamp
        .setPosition(x, y + r * 0.24)
        .setDisplaySize(39, 39)
        .setAlpha(fade)
        .setVisible(this.hp > 0);
      if (t >= 0.75 && this.pulse === 1900 && this.hp > 0) {
        this.pulse = 0;
        createShipLabel(this.s.scene, x, y + 55, 'BREAK THE CLAMP', '#ffd887');
      }
    }
    // Preserve the interactive clamp at full strength while the creature recedes under a pickup.
    let opacity = air ? 0.6 : 0.96;
    if (kind === 'calf' || kind === 'leviathan') {
      opacity = 0.8;
      for (const pickup of this.s.powerUpGroup.getChildren() as Phaser.Physics.Arcade.Sprite[]) {
        if (pickup.active)
          opacity = Math.min(opacity, Phaser.Math.Clamp(Math.hypot(pickup.x - x, pickup.y - y) / span, 0.42, 0.8));
      }
    }
    obj.setAlpha(opacity * fade);
    this.light
      .setPosition(x, y)
      .setDisplaySize(r * 3.1, r * 3.1)
      .setAlpha(0.23 * fade);
    return r;
  }

  private interact(kind: Site[0], r: number, dt: number, ships: EnemyBase[], shots: Bullet[], incoming: EnemyBullet[]) {
    const { scene, player, enemyPool, shipSystems, effectsManager } = this.s;
    const obj = this.object;
    const { x, y } = obj;
    const inside = player.isAlive && near(player, obj, r);
    switch (kind) {
      case 'shadow': {
        const hidden = inside && this.s.landscape.landmarks[this.pass - 1].visible;
        if (hidden && !enemyPool.masked) createShipLabel(scene, player.x, player.y, 'OFF RADAR', '#b6c8ff');
        enemyPool.masked = hidden;
        break;
      }
      case 'aurora':
      case 'storm': {
        const inBelt = (p: Point) =>
          Math.abs(p.x - x) < obj.displayWidth * 0.38 &&
          Math.abs(p.y - y - Math.tan(obj.rotation) * (p.x - x)) < r * 0.71;
        if (player.isAlive && inBelt(player)) {
          this.light.setAlpha(0.84);
          if (kind === 'storm') shipSystems.adjustCharge(dt * 0.00028);
          if (kind === 'aurora') {
            this.ride += dt;
            if (this.ride >= 700) {
              this.ride = -Infinity;
              createShipLabel(scene, x, y, shield(this.s) ? 'SHIELD +1' : 'SHIELD FULL', '#8afada');
            }
          }
        }
        for (const b of incoming) if (b.active && inBelt(b)) b.kill();
        break;
      }
      case 'vent': {
        const phase = this.elapsed % 3000;
        const hot = phase > 2100;
        const range = r * 1.65;
        const charge = Math.min(1, phase / 2100);
        this.vent
          ?.setVisible(true)
          .setPosition(x, y - r * 0.45)
          .setDisplaySize(r * 3, r * (0.58 + charge * 1.4))
          .setAlpha(charge * obj.alpha);
        this.light.setDisplaySize(range * 4, range * 3.6).setAlpha(charge);
        obj.setTint(Phaser.Display.Color.GetColor(255, 255 - 95 * charge, 255 - 170 * charge));

        if (!hot) break;
        if (near(player, obj, range)) this.s.collisionManager.hitByEruption();
        if (this.elapsed >= this.pulse) {
          this.pulse = this.elapsed + 2000;
          effectsManager.createExplosion(x, y, 1);
          for (const ship of ships) if (ship.active && near(ship, obj, range)) damage(this.s, ship, 5);
        }
        break;
      }
      case 'rotor': {
        const dx = Math.cos(obj.rotation) * r * 2.7,
          dy = Math.sin(obj.rotation) * r * 2.7;

        for (const group of [shots, incoming])
          for (const b of group) {
            if (
              b.active &&
              (near(b, obj, r) || (near(b, obj, 2.7 * r) && Math.abs((b.x - x) * dy - (b.y - y) * dx) < 2.7 * r * 10))
            )
              b.kill();
          }
        break;
      }
      case 'ruin':
      case 'sail': {
        for (const b of incoming) if (b.active && near(b, obj, r)) b.kill();
        for (const b of shots) {
          if (!b.active || !near(b, obj, r) || !b.registerHit(obj)) continue;
          effectsManager.createSparkBurst(b.x, b.y);
          this.hp -= player.damage;
          if (this.hp > 0) continue;
          effectsManager.createExplosion(x, y, 1.3);
          this.s.scoreManager.addScore(150);
          effectsManager.createScorePopup(x, y, 150);
          for (const ship of ships) if (ship.active && near(ship, obj, 190)) damage(this.s, ship, 10);
          for (const shot of incoming) if (shot.active && near(shot, obj, 190)) shot.kill();
          if (kind === 'sail') shipSystems.adjustCharge(0.18);
          return this.clear();
        }
        break;
      }
      case 'mirror': {
        bend([], incoming, obj, r, dt, false);
        if (this.elapsed < this.pulse) break;
        for (const b of shots) {
          if (!b.active || !near(b, obj, r) || !b.registerHit(obj)) continue;
          this.pulse = this.elapsed + 240;
          effectsManager.createSparkBurst(b.x, b.y);
          for (const vx of [-215, 0, 215]) this.s.bulletPool.fire(b.x, y - r - 6, vx, -558, {}, 'dart');
          break;
        }
        break;
      }
      case 'calf': {
        for (const b of incoming) if (b.active && near(b, obj, r)) b.kill();
        bend([], incoming, obj, r * 1.65, dt, false);
        if (!this.hp) break;
        const clamp = this.clamp!;
        for (const b of shots) {
          if (!b.active || !near(b, clamp, 29) || !b.registerHit(clamp)) continue;
          effectsManager.createSparkBurst(b.x, b.y);
          this.hp = Math.max(0, this.hp - player.damage);
          if (this.hp) continue;
          clamp.setVisible(false);
          this.freed |= 1 << (this.pass - 1);
          updatePlayerState(scene.registry, { freed: this.freed });
          this.s.scoreManager.addScore(600);
          effectsManager.createSurgePulse(x, y);
          for (const shot of incoming) if (shot.active && near(shot, obj, 260)) shot.kill();
          createShipLabel(scene, x, y, 'LEVIATHAN FREE +600', '#7fffe8');
          this.startled = this.elapsed;
          break;
        }
        break;
      }
      case 'prism':
        bend(shots, incoming, obj, r, dt, false);
        break;
      case 'ice':
      case 'wreck':
      case 'nest':
      case 'leviathan':
        if (kind === 'ice' || kind === 'wreck') for (const b of incoming) if (b.active && near(b, obj, r)) b.kill();
        if (kind === 'wreck') {
          if (inside) this.velocity = 285;
          this.push += this.velocity * dt * 0.001;
          this.velocity *= Math.exp(-dt * 0.00085);
          if (this.push > 30)
            for (const ship of ships)
              if (ship.active && near(ship, obj, r)) {
                damage(this.s, ship, 8);
                effectsManager.createExplosion(x, y, 0.8);
                return this.clear();
              }
        }
        if (kind === 'nest' && this.elapsed >= this.pulse) {
          this.pulse += 2300;
          // Only hatch above the pilot, leaving time to dodge.
          if (player.y > y + 160 && ships.filter((a) => a.active).length < 8) enemyPool.spawnEnemy('swarmling', x, y);
        }
        for (const b of shots) {
          if (!b.active || !near(b, obj, r) || !b.registerHit(obj)) continue;
          effectsManager.createSparkBurst(b.x, b.y);
          if (kind === 'wreck') {
            this.velocity = Math.min(460, this.velocity + 168);
            continue;
          }
          if (kind === 'leviathan') {
            // A startled creature sweeps the lane clear as it dives away.
            for (const shot of incoming) if (shot.active && near(shot, obj, 200)) shot.kill();
            effectsManager.pulseLight(x, y, 0x77ffe5, 310, 1.35, 550);
            this.startled = this.elapsed;
            break;
          }
          this.hp -= player.damage;
          if (this.hp <= 0) {
            effectsManager.createExplosion(x, y, 1);
            if (kind === 'nest') {
              this.s.scoreManager.addScore(350);
              effectsManager.createScorePopup(x, y, 350);
            }
            return this.clear();
          }
        }
        break;
    }
  }
}
