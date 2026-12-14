import { drawShieldCharge } from './markers';
import { bend, near, clearShots, sweepRotor, inBelt } from './fields';
import type { LevelConfig } from '@/config/LevelsConfig';
import { scenery, type Site } from './scenery';
import Phaser from 'phaser';
import type { Sector } from '@/scenes/gameScene/gameplaySession';
import type { Bullet } from '@/entities/Bullet';
import type { EnemyBullet } from '@/entities/EnemyBullet';
import type { EnemyBase } from '@/entities/enemies/EnemyBase';
import { collectShield } from '../PlayerState';
import { PARTICLE_ATLAS, PARTICLE } from '../effects/particleTextureFactory';
import { createShipLabel } from '../effects/ephemeralOverlayTweens';

export function damage(s: Sector, ship: EnemyBase, amount: number) {
  ship.takeDamage(amount);
  if (!ship.active) s.effectsManager.createEnemyExplosion(ship.x, ship.y, ship.enemyType, 1);
}

export function shield(s: Sector) {
  if (!collectShield(s.player)) return false;
  s.effectsManager.createShieldImpact(s.player.x, s.player.y);
  return true;
}

/** A single local interaction, visible before it can affect the player. All motion is world-space. */
export class Terrain {
  private object: Phaser.GameObjects.Image;
  private light: Phaser.GameObjects.Image;
  private blades: Phaser.GameObjects.Image[] = [];
  private clamp?: Phaser.GameObjects.Image;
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
  private absorbed = 0;
  private detonation = 0;
  constructor(
    private s: Sector,
    private readonly config: LevelConfig
  ) {
    const { scene } = s;
    if (config.terrain === 'calf') {
      this.clamp = scene.add.image(0, 0, 'mechanisms', '0').setDepth(1.81).setTint(0xff7846).setVisible(false);
    }
    if (config.terrain === 'vent')
      this.vent = scene.add
        .image(0, 0, 'eruption')
        .setBlendMode(Phaser.BlendModes.ADD)
        .setVisible(false)
        .setDepth(1.75)
        .setOrigin(0.5, 0.8);
    if (config.terrain === 'rotor')
      this.blades = [0, 1].map(() =>
        scene.add.image(0, 0, 'mechanisms', '2').setDisplaySize(116, 44).setDepth(1.65).setVisible(false)
      );
    this.object = scene.add.image(0, 0, 'transit', '0').setDepth(1.7).setVisible(false);
    this.light = scene.add.image(0, 0, PARTICLE_ATLAS, PARTICLE.glow).setDepth(1.6).setVisible(false);
  }
  clear() {
    if (!this.site) return;
    if (this.detonation && (this.site === 'wreck' || this.site === 'ice')) this.s.calls?.cancel(this.site);
    this.vent?.setVisible(false);
    this.object.setVisible(false);
    this.light.setVisible(false);
    for (const blade of this.blades) blade.setVisible(false);
    this.s.enemyPool.masked = false;
    this.clamp?.setVisible(false);
    this.site = undefined;
  }
  update(dt: number, ink: Phaser.GameObjects.Graphics, ships: EnemyBase[], shots: Bullet[], incoming: EnemyBullet[]) {
    // The lens that bends starlight is the same mass that curves shots. Never spawn a second one.
    if (this.config.terrain === 'lens') {
      const lens = this.s.parallax.optics?.lens;
      if (lens) {
        const radius = lens.displayWidth * 0.34;
        bend(shots, lens, radius, dt, 'gravity', 'friendly');
        bend(incoming, lens, radius, dt, 'gravity', 'incoming');
        if (this.s.campaign)
          for (const ship of ships) {
            if (!ship.active || ship.order?.retreat || ship.order?.yielding || !near(ship, lens, radius)) continue;
            const pull = Phaser.Math.Clamp((lens.x - ship.x) * 1.6, -95, 95);
            ship.x = Phaser.Math.Clamp(ship.x + (pull * dt) / 1000, 18, this.s.scene.scale.width - 18);
          }
      }
      return;
    }
    if (!this.site) this.approach(this.config.terrain);
    if (!this.site) return;
    const t = (this.elapsed += dt) * 0.001;
    if (t >= 10 || (this.startled && this.elapsed - this.startled >= 800)) return this.clear();
    const r = this.position(this.site, t);
    if (this.startled || t < 0.75 || t > 9.25) {
      this.vent?.setVisible(false);
      this.s.enemyPool.masked = false;
      return;
    }
    this.interact(this.site, r, dt, ink, ships, shots, incoming);
  }

  private approach(site: Site) {
    const { landmarks } = this.s.landscape;
    const point = landmarks[this.pass];
    if (point && this.s.levelManager.travelSeconds >= point.site.start + (site === 'shadow' ? -2 : 2)) {
      this.pass++;
      this.site = this.pass === 2 && this.config.migration ? 'leviathan' : site;

      this.absorbed = this.detonation = 0;
      this.elapsed = this.push = this.ride = this.velocity = this.startled = 0;
      this.bearing = point.bearing * (this.s.parallax.sky.mirrored ? -1 : 1);
      const kind = this.site;
      if (kind === 'aurora' && this.pass === 1)
        createShipLabel(
          this.s.scene,
          this.s.scene.scale.width / 2,
          this.s.scene.scale.height * 0.42,
          'RIDE THE LIGHTS • +1 SHIELD',
          '#91ffdd',
          2000
        );
      const [key, frame, color, , hp] = scenery[kind];
      this.pulse = kind === 'mirror' ? 0 : 1900;
      this.hp = hp;
      if (kind === 'calf' && this.s.director.freed & (1 << (this.pass - 1))) this.hp = 0;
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

  private position(kind: Site, t: number) {
    const [, , , radius] = scenery[kind];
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

  private interact(
    kind: Site,
    r: number,
    dt: number,
    ink: Phaser.GameObjects.Graphics,
    ships: EnemyBase[],
    shots: Bullet[],
    incoming: EnemyBullet[]
  ) {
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
        const slope = Math.tan(obj.rotation);
        const riding = player.isAlive && inBelt(player, obj, slope, r);
        if (kind === 'storm' && this.s.campaign) enemyPool.masked = riding;
        if (riding) {
          this.light.setAlpha(0.84);
          if (kind === 'storm') shipSystems.adjustCharge(dt * 0.00028);
          if (kind === 'aurora') {
            this.ride += dt;
            if (this.ride > 0) drawShieldCharge(ink, player.x, player.y - 36, this.ride / 700);
            if (this.ride >= 700) {
              this.ride = -Infinity;
              createShipLabel(scene, x, y, shield(this.s) ? 'SHIELD +1' : 'SHIELD FULL', '#8afada');
            }
          }
        }
        for (const b of incoming) if (b.active && inBelt(b, obj, slope, r)) b.kill();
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
      case 'rotor':
        sweepRotor(obj, r, shots);
        sweepRotor(obj, r, incoming);
        break;
      case 'ruin':
      case 'sail': {
        clearShots(incoming, obj, r);
        for (const b of shots) {
          if (!b.active || !near(b, obj, r) || !b.registerHit(obj)) continue;
          effectsManager.createSparkBurst(b.x, b.y);
          this.hp -= player.damage;
          if (this.hp > 0) continue;
          effectsManager.createExplosion(x, y, 1.3);
          this.s.scoreManager.addScore(150);
          effectsManager.createScorePopup(x, y, 150);
          for (const ship of ships) if (ship.active && near(ship, obj, 190)) damage(this.s, ship, 10);
          clearShots(incoming, obj, 190);
          if (kind === 'sail') shipSystems.adjustCharge(0.18);
          return this.clear();
        }
        break;
      }
      case 'mirror': {
        bend(incoming, obj, r, dt, 'repulsion', 'incoming');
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
        clearShots(incoming, obj, r);
        bend(incoming, obj, r * 1.65, dt, 'repulsion', 'incoming');
        if (!this.hp) break;
        const clamp = this.clamp!;
        for (const b of shots) {
          if (!b.active || !near(b, clamp, 29) || !b.registerHit(clamp)) continue;
          effectsManager.createSparkBurst(b.x, b.y);
          this.hp = Math.max(0, this.hp - player.damage);
          if (this.hp) continue;
          clamp.setVisible(false);
          if (!this.s.director.freeCalf(1 << (this.pass - 1))) break;
          this.s.scoreManager.addScore(600);
          effectsManager.createSurgePulse(x, y);
          clearShots(incoming, obj, 260);
          createShipLabel(scene, x, y, 'LEVIATHAN FREE +600', '#7fffe8');
          this.startled = this.elapsed;
          break;
        }
        break;
      }
      case 'prism':
        bend(shots, obj, r, dt, 'repulsion', 'friendly');
        bend(incoming, obj, r, dt, 'repulsion', 'incoming');
        break;
      case 'ice':
      case 'wreck':
      case 'nest':
      case 'leviathan':
        if (kind === 'ice' || kind === 'wreck') {
          const intercepted = clearShots(incoming, obj, r);
          if (intercepted) {
            effectsManager.createShieldImpact(x, y);
            if (!this.absorbed && kind === 'ice') createShipLabel(scene, x, y, 'ICE COVER', '#9bfaff', 1500);
            this.absorbed += intercepted;
          }
          if (this.s.campaign && this.absorbed >= 3 && (this.detonation || this.elapsed < 8300)) {
            if (!this.detonation) {
              this.detonation = this.elapsed + 850;
              this.s.calls?.post(kind, 4050, true);
              createShipLabel(scene, x, y, kind === 'ice' ? 'ICE FRACTURE' : 'REACTOR HOT', '#ffdb93');
            }
            obj.setTint(kind === 'ice' ? 0xffffff : 0xff7846);
            this.light.setAlpha(0.85);
            if (this.elapsed >= this.detonation) {
              effectsManager.createExplosion(x, y, 1);
              clearShots(incoming, obj, 165);
              for (const ship of ships)
                if (ship.active && near(ship, obj, 165)) damage(this.s, ship, kind === 'ice' ? 3 : 9);
              return this.clear();
            }
          }
        }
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
            clearShots(incoming, obj, 200);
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
