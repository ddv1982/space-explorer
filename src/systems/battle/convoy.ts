import { combatWidth } from '@/utils/flightFrame';
import type Phaser from 'phaser';
import type { EnemyBullet } from '@/entities/EnemyBullet';
import type { ConvoyContext } from './contracts';
import { prefersReducedMotion } from '@/utils/device';
import { getBackgroundMotion } from '@/config/motionSettings';
import { filmImage } from '../flight/filmSprites';
import { createSeededRandom } from '@/utils/seededRandom';
import { ease } from '../flight/passage';
import { getPlayerState } from '../PlayerState';
import { PARTICLE, PARTICLE_ATLAS } from '../effects/particleTextureFactory';
import { createShipLabel } from '../effects/ephemeralOverlayTweens';
import { near, clearShots } from './fields';
import { drawMedicalBeacon } from './markers';
import { grantBattleShield } from './actions';

import { audioManager } from '../AudioManager';
import { returningCrew } from '../narrative/consequences';
import { lifeline, breakwater, convoyX } from './breakwater';
type Event =
  'carrier' | 'collapse' | 'evacuation' | 'landing' | 'skirmish' | 'defection' | 'flare' | 'migration' | 'ferry';

function convoyY(event: Event, t: number) {
  return event === 'landing' ? 0.3 + 0.05 * t : 0.78 - 0.048 * t;
}

interface Vessel {
  hull: Phaser.GameObjects.Image;
  cover: number;
  saved: number;
}

// One event replaces a scheduled escort. It never adds a second hostile wave.
export class Convoy {
  private readonly vessels: Vessel[] = [];
  private readonly fleet: Phaser.GameObjects.Image[] = [];
  private readonly drift = getBackgroundMotion() === 'glide' && !prefersReducedMotion();
  private ally?: string;
  private answering = 0;
  private predicted = false;
  private readonly wreck: Phaser.GameObjects.Image[] = [];
  private readonly surprise: number;
  private cover?: ReturnType<typeof breakwater>;
  private readonly random: () => number;
  private event: Event = 'evacuation';
  private reserved?: Event;
  private guest?: Phaser.GameObjects.Image;
  private sign = 1;
  private visit = 0;
  private count = 0;
  private first = 0;
  private volley = 0;

  constructor(private s: ConvoyContext) {
    const state = getPlayerState(s.scene.registry);
    const { runSeed, level } = state;
    if (s.campaign) this.ally = returningCrew(state);
    this.surprise = createSeededRandom('wake-' + runSeed + '-' + level)();
    this.random = createSeededRandom('distress-' + runSeed + '-' + level);
  }

  private choose(fleet: boolean): Event {
    const { director, levelManager, campaign } = this.s;
    if (!campaign) return fleet ? 'skirmish' : 'evacuation';
    if (director.splitConvoy) return 'ferry';
    if (director.defector && this.visit === 0 && [5, 9, 11, 13].includes(levelManager.currentLevel)) return 'defection';
    if (this.visit === 0 && levelManager.currentLevel >= 3 && this.surprise < 0.44)
      return this.surprise < 0.22 ? 'carrier' : 'collapse';
    if (fleet) return 'skirmish';
    if (levelManager.currentLevel < 3) return 'evacuation';
    const config = levelManager.getLevelConfig();
    if (config.migration && this.random() < 0.65) return 'migration';
    if (this.random() < 0.5) return 'evacuation';
    return config.terrain === 'vent' || config.terrain === 'sail' || config.terrain === 'storm' ? 'flare' : 'landing';
  }
  /** Pick the seeded event once, even when the approach is held up by traffic. */
  drawForecast(ink: Phaser.GameObjects.Graphics, side: number) {
    const event = (this.reserved ??= this.choose(false));
    const { scale } = this.s.scene;
    // A defector flies in from the background. Mark the end of that dive.
    const t = event === 'defection' ? 2 : 1.3;
    const split = event === 'ferry';
    const y = scale.height * convoyY(event, t);
    const x = convoyX(combatWidth(scale), split ? -side : side, t);
    const colour = split ? 0xffd679 : 0x93ffdc;
    // A fork in the engine wake, anchored to the actual reserved flight path.
    for (let i = 0; i < 10; i++) {
      const at = t + i * 0.21;
      const px = convoyX(combatWidth(scale), split ? -side : side, at);
      const py = scale.height * convoyY(event, at);
      ink.lineStyle(3, colour, 0.85 - i * 0.08).lineBetween(px - 6, py, px + 6, py);
      if (i)
        ink
          .lineStyle(2, 0xffbb79, 0.62 - i * 0.06)
          .lineBetween(px + i * side * 4, py + 5, px + i * side * 4 + 4, py + 5);
    }
    ink.fillStyle(colour, 0.85).fillTriangle(x, y - 9, x - 7, y + 6, x + 7, y + 6);
  }

  begin(fleet: boolean, side: number) {
    const { scene, director, calls, levelManager } = this.s;
    const event = (this.event = this.reserved ?? this.choose(fleet));
    if (event === 'carrier' || event === 'collapse') {
      this.cover ??= breakwater(this.s, event === 'carrier');
      this.cover.start();
      if (!this.reserved) calls?.post(event === 'carrier' ? 'farCarrier' : 'farHeavy', 7500);
    }
    this.predicted = !!this.reserved;
    this.reserved = undefined;
    if (event === 'ferry' && !this.wreck.length) {
      for (let i = 0; i < 3; i++)
        this.wreck.push(scene.add.image(0, 0, 'frontier', '1').setDepth(-3).setVisible(false).setTint(0x887483));
    }
    this.visit++;
    this.sign = side;
    this.answering = 0;
    this.volley = 0;
    this.count = event === 'ferry' ? 2 : 1;
    director.convoy();
    // A checkpoint can already have Meridian safely away while Lark still needs cover.
    this.first = event === 'ferry' && !director.namedCrew ? 1 : 0;
    if (event === 'skirmish' && this.s.campaign && !director.namedCrew) calls?.post('farDive', 6500);
    if (event === 'collapse') director.mark('wrecks');
    if (event === 'landing' && !director.namedCrew) calls?.post('landing', 7400);
    if (event === 'defection' && levelManager.currentLevel === 9) calls?.post('defector', 7200);
    for (let i = 0; i < this.count; i++) {
      const v = (this.vessels[i] ??= {
        hull: scene.add
          .image(0, 0, 'transit', '0')
          .setName(i ? 'school-ferry' : 'escort-transport')
          .setVisible(false)
          .setDepth(2.4),
        cover: 0,
        saved: 0,
      });
      v.cover = 0;
      v.saved = 0;
      v.hull.setTint(i ? 0xffe6a8 : 0x9bfffa);
    }
    if (event === 'skirmish' || event === 'defection') {
      if (!this.fleet.length)
        for (let i = 0; i < 16; i++)
          this.fleet.push(
            scene.add
              .image(0, 0, 'helper-ship')
              .setDepth(0.6)
              .setVisible(false)
              .setScale(0.32 + (i % 5) * 0.065)
              .setTint(i % 2 ? 0xff956b : 0x79dfff)
          );
    }
    if (event === 'migration') this.guest = filmImage(scene, 3, 1.3).setTint(0x84ffde);
    if (event === 'defection')
      this.guest = scene.add.image(0, 0, 'fighter-texture', '1').setDepth(2.35).setTint(0x74ffef);
    if (event === 'flare')
      this.guest = scene.add
        .image(0, 0, PARTICLE_ATLAS, PARTICLE.flare)
        .setDepth(-3)
        .setTint(0xffbb75)
        .setBlendMode('ADD');
    this.guest?.setVisible(false);
    return event;
  }
  get complete() {
    return (this.first === 1 || !!this.vessels[0].saved) && (this.count === 1 || !!this.vessels[1].saved);
  }
  get skirmish() {
    return this.count > 0 && (this.event === 'skirmish' || this.event === 'defection');
  }

  private backdrop(t: number, ink: Phaser.GameObjects.Graphics, shots: EnemyBullet[]) {
    const { scene, effectsManager } = this.s;
    const w = combatWidth(scene.scale);
    const { height: h } = scene.scale;
    const fade = Math.min(1, t, 10.5 - t);
    const drift = this.drift ? t : 4;
    if (this.event === 'ferry') {
      // The broken station sweeps across the convoy. Its intact segments
      // block incoming fire, with exactly the same geometry used for the shadow.
      const size = Math.min(w * 0.16, 112);
      const split = ease((drift - 3) / 4);
      this.wreck.forEach((piece, i) => {
        const side = i - 1;
        const x = w * (0.5 + this.sign * (0.5 - drift / 10.5) * 0.8) + side * size * (0.76 + split * 0.78);
        const y = h * (0.36 + drift * 0.019) + side * size * (0.13 + split * 0.37);
        piece
          .setVisible(true)
          .setPosition(x, y)
          .setAngle(side * split * 42)
          .setDisplaySize(size, size * 0.8)
          .setAlpha(0.74 * fade);
        if (fade < 0.5) return;
        ink.fillStyle(0x081421, 0.17).fillRect(x - size * 0.32, y, size * 0.64, size * 0.88);
        for (const shot of shots)
          if (shot.active && Math.abs(shot.x - x) < size * 0.32 && shot.y >= y && shot.y < y + size * 0.88) {
            effectsManager.createGrazeSpark(shot.x, shot.y);
            shot.kill();
          }
      });
    }
    if (this.skirmish) {
      for (const [i, ship] of this.fleet.entries()) {
        const p = (Math.floor(i / 2) * 0.382 + 0.089 * drift) % 1;
        const tilt = Math.sin(i + drift) * 0.18;
        ship
          .setVisible(true)
          .setAlpha(0.59 * fade * Math.min(1, p * 8, (1 - p) * 8))
          .setPosition(
            w * (i % 2 ? 1 - p : p),
            h * (0.14 + ((i * 17) % 29) * 0.008 + 0.15 * (i % 2 ? p : 1 - p) + tilt * 0.16)
          )
          .setRotation((i % 2 ? -1 : 1) * 1.57 + tilt);
        if (this.drift && (i + Math.floor(t * 4)) % 7 === 0) {
          const other = this.fleet[i ^ 1];
          if (other.visible)
            ink
              .lineStyle(1, i % 2 ? 0xff956b : 0x79dfff, 0.22 * ship.alpha)
              .lineBetween(ship.x, ship.y, ship.x + (other.x - ship.x) * 0.18, ship.y + (other.y - ship.y) * 0.18);
        }
      }
    }
    if (this.event === 'carrier' || this.event === 'collapse') this.cover?.draw(t, this.sign, this.drift, ink, shots);
    const guest = this.guest;
    if (!guest) return;
    const p = drift / 10.5;
    guest.setVisible(true);
    if (this.event === 'flare') {
      guest
        .setPosition(w * 0.5, h * 0.15)
        .setDisplaySize(w * 1.6, h * (0.09 + 0.3 * ease(t / 4)))
        .setAlpha(fade * ease(t / 4) * ease((8 - t) / 4) * 0.7);
      return;
    }
    const whale = this.event === 'migration';
    const span = whale ? Math.min(325, w * 0.4) : 34;
    const dive = whale || !this.drift ? 1 : ease(t / 1.7);
    guest
      .setPosition(
        w * (0.5 + this.sign * (p - 0.5) * 0.86),
        h * (whale ? 0.34 + 0.22 * p : 0.23 + 0.37 * Math.sin(p * Math.PI))
      )
      .setDisplaySize(span * (0.25 + 0.75 * dive), span * (0.25 + 0.75 * dive))
      .setAlpha(fade * (whale ? 0.63 : 1))
      .setFlipY(!whale)
      .setAngle(this.sign * (whale ? 66 : 125 * (1 - dive)));
    if (dive < 1) return;
    if (fade > 0.6 && clearShots(shots, guest, span * 0.34)) effectsManager.createGrazeSpark(guest.x, guest.y);
    if (!whale && t >= this.volley && t > 1 && t < 10 && this.s.player.isAlive) {
      this.volley = t + 1.4;
      this.s.bulletPool.fire(guest.x, guest.y - 16, 0, -580, {}, 'dart');
    }
  }

  update(age: number, dt: number, ink: Phaser.GameObjects.Graphics, shots: EnemyBullet[]) {
    const { scene, player, director } = this.s;
    const width = combatWidth(scene.scale);
    const { height } = scene.scale;
    const t = Math.min(10.5, age / 1000);
    this.backdrop(t, ink, shots);
    if (this.answering && t < 10.5 && age - this.answering < 1800) {
      const level = this.s.levelManager.currentLevel;
      const strength = Math.min(1, (1800 - age + this.answering) / 350, (10.5 - t) * 3);
      const y = height * convoyY(this.event, t);
      if (level !== 9) lifeline(ink, shots, y, width, false, strength);
      if (level !== 6) lifeline(ink, shots, convoyX(width, this.sign, t), height, true, strength);
    }
    for (let i = this.first; i < this.count; i++) {
      const v = this.vessels[i];
      const side = i ? -this.sign : this.sign;
      const lift = v.saved ? Math.min(1, (age - v.saved) / 1350) : 0;
      const fromBattle = this.s.campaign && this.drift && this.skirmish;
      const arrive = fromBattle ? ease(t / 2) : 1;
      const x = convoyX(width, side, t) + side * lift * lift * width * 0.18;
      const fall = convoyY(this.event, t);
      const y =
        height *
        (0.24 +
          (fall - 0.24) * arrive -
          lift * lift +
          (fromBattle || this.event === 'landing' ? 0 : Math.max(0, 1.3 - t) ** 2 * 0.22));
      const hull = v.hull
        .setVisible(true)
        .setPosition(x, y)
        .setFlipX(side < 0)
        .setAngle(-side * 32)
        .setAlpha(Math.min(1, t, 10.5 - t, 1 - lift))
        .setScale((1.06 - 0.025 * t - lift * 0.45) * (0.2 + 0.8 * arrive) * (i ? 0.76 : 1));
      if (
        this.drift &&
        !v.saved &&
        (fromBattle || this.event === 'landing') &&
        Math.floor(age / 180) !== Math.floor((age - dt) / 180)
      )
        this.s.effectsManager.trailDamagedHull(x + side * 14, y + 10);
      if (v.saved || t < 0.7 || t > 10 || arrive < 0.85) continue;
      const close = player.isAlive && near(player, hull, Math.min(98, width * (this.count === 2 ? 0.18 : 0.23)));
      if (
        this.visit === 1 &&
        this.s.campaign &&
        this.s.levelManager.currentLevel === 1 &&
        t >= 1 &&
        age - dt < 1000 &&
        !close
      )
        createShipLabel(scene, x, y, 'FLY BESIDE THE SHUTTLE', '#aaffed', 2100);
      if (close) v.cover += dt;
      if (this.ally && close && v.cover >= 350 && t < 9) {
        this.answering = age;
        audioManager.playDiscoveryNote(2, 0.3);
        audioManager.playDiscoveryNote(9, 0.23, 0.25);
        createShipLabel(scene, width / 2, height * 0.36, this.ally + ' • COVERING YOU', '#94ffdd', 1450);
        this.ally = undefined;
      }
      for (const shot of shots)
        if (shot.active && near(shot, hull, 30)) {
          shot.kill();
          this.s.effectsManager.createShieldImpact(x, y);
          if (!close) v.cover = Math.max(0, v.cover - 400);
        }
      if (director.namedCrew === 'halcyon') drawMedicalBeacon(ink, x, y);
      const colour = i ? 0xffd679 : 0x93ffdc;
      ink.lineStyle(5, 0x021528, 0.95).lineBetween(x - 23, y + 34, x + 23, y + 34);
      ink.lineStyle(2, colour, 0.45).lineBetween(x - 22, y + 34, x + 22, y + 34);
      if (v.cover > 0)
        ink.lineStyle(3, colour, 1).lineBetween(x - 22, y + 34, x - 22 + 44 * Math.min(1, v.cover / 1200), y + 34);
      if (close) {
        ink.lineStyle(2, 0xaaffed, 0.65).lineBetween(x, y, player.x, player.y);
      }
      if (v.cover >= 1200) {
        v.saved = age;
        this.s.shipSystems.signature.gain(0.35);
        const crew = director.namedCrew;
        if (i) {
          director.ferry(true);
          createShipLabel(scene, x, y, 'LARK • FORECAST CHANGED', '#ffe6a8', 1600);
        } else {
          const first = director.saveTransport(this.s.shipSystems.getSystems().support === 'wingman');
          const firstCall = first && this.s.campaign && this.s.levelManager.currentLevel === 1;
          if (firstCall && this.predicted) this.s.calls?.post('unsent', 8000, true);
          const name = firstCall
            ? 'SHUTTLE SAFE'
            : crew === 'orison'
              ? 'ORISON • FORECAST CHANGED'
              : crew
                ? crew.toUpperCase()
                : 'RESCUED';
          const label = name + (grantBattleShield(this.s) ? ' • +1 SHIELD' : '');
          createShipLabel(scene, x, y, label, '#95ffdd', 2050);
          if (first && this.s.campaign) {
            const points = firstCall ? 2500 : 1250;
            this.s.scoreManager.addScore(points);
            this.s.effectsManager.createScorePopup(x, y + 22, points);
          }
        }
      }
    }
  }
  end(age: number) {
    if (this.count) {
      this.s.calls?.cancel('landing');
      if (this.event === 'carrier' || this.event === 'collapse' || this.event === 'skirmish')
        this.s.calls?.cancel(
          this.event === 'carrier' ? 'farCarrier' : this.event === 'skirmish' ? 'farDive' : 'farHeavy'
        );
      this.s.calls?.cancel('twoShips');
      this.s.calls?.cancel('defector');
    }
    if (this.count === 2 && age >= 10000 && !this.vessels[1].saved) this.s.director.ferry(false);
    this.cover?.hide();
    this.count = 0;
    for (const v of this.vessels) v.hull.setVisible(false);
    for (const ship of this.fleet) ship.setVisible(false);
    for (const piece of this.wreck) piece.setVisible(false);
    this.guest?.destroy();
    this.guest = undefined;
  }
}
