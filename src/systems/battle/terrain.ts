import { rotorAngle, terrainTime } from '../flight/sectorRoute';
import { mixColor } from '@/utils/colorUtils';
import { combatWidth } from '@/utils/flightFrame';
import type { LevelConfig } from '@/config/LevelsConfig';
import { scenery, type Site } from './scenery';
import Phaser from 'phaser';
import type { TerrainContext } from './contracts';
import type { Bullet } from '@/entities/Bullet';
import type { EnemyBullet } from '@/entities/EnemyBullet';
import type { EnemyBase } from '@/entities/enemies/EnemyBase';
import type { Fighter } from '@/entities/enemies/Fighter';
import { PARTICLE_ATLAS, PARTICLE } from '../effects/particleTextureFactory';
import { createShipLabel } from '../effects/ephemeralOverlayTweens';
import {
  VENT_CHARGE_MS,
  VENT_PERIOD_MS,
  applyLensGravity,
  interactTerrainSite,
  type TerrainSiteSprites,
  type TerrainSiteState,
} from './terrainMechanics';

const hints: Partial<Record<Site, string>> = {
  aurora: 'RIDE THE LIGHTS • +1 SHIELD',
  storm: 'RIDE THE WIND • SHOTS BEND',
  rotor: 'TAKE COVER OR BREAK THE HUB',
  sail: 'FLARE COVER UNDER THE SAIL',
};

/** Sites that also stand on the ground of a set piece. */
const LOW_PASS_SITES = new Set<Site>(['vent', 'rotor', 'prism', 'wreck']);

/** A single local interaction, visible before it can affect the player. All motion is world-space. */
export class Terrain {
  private object: Phaser.GameObjects.Image;
  private light: Phaser.GameObjects.Image;
  private blades: Phaser.GameObjects.Image[] = [];
  private clamp?: Phaser.GameObjects.Image;
  private vent?: Phaser.GameObjects.Image;
  private site?: Site;
  private arenaPhase = 1;
  arenaDisabled = false;
  private mist = false;
  private bearing = 0;
  private readonly state: TerrainSiteState = {
    pass: 0,
    elapsed: 0,
    hp: 0,
    velocity: 0,
    startled: 0,
    pulse: 0,
    ride: 0,
    push: 0,
    absorbed: 0,
    detonation: 0,
  };
  private readonly sprites: TerrainSiteSprites;

  constructor(
    private s: TerrainContext,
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
    this.sprites = { object: this.object, light: this.light, clamp: this.clamp, vent: this.vent };
  }

  clear() {
    if (!this.site) return;
    if (this.state.detonation && (this.site === 'wreck' || this.site === 'ice')) this.s.calls?.cancel(this.site);
    this.vent?.setVisible(false);
    this.object.setVisible(false);
    this.light.setVisible(false);
    for (const blade of this.blades) blade.setVisible(false);
    this.s.enemyPool.masked = false;
    this.s.collisionManager.solarShelter = false;
    this.clamp?.setVisible(false);
    this.s.landscape.siteLight?.(0);
    this.site = undefined;
  }

  get arenaElapsed() {
    const t = this.state.elapsed;
    return this.site && !this.state.startled && t >= 750 && t <= 9250 ? t : 0;
  }

  get arenaSite() {
    if (this.config.terrain === 'lens') return this.s.parallax.optics?.lens ?? undefined;
    return this.arenaElapsed ? this.object : undefined;
  }

  get cover() {
    if (
      !this.state.detonation &&
      !this.state.push &&
      (this.site === 'ice' ||
        this.site === 'ruin' ||
        this.site === 'rotor' ||
        this.site === 'sail' ||
        this.site === 'wreck')
    )
      return this.arenaSite;
  }

  update(
    dt: number,
    ink: Phaser.GameObjects.Graphics,
    ships: EnemyBase[],
    shots: Bullet[],
    incoming: EnemyBullet[],
    phase = 0
  ) {
    // Match the two nebula banks painted on the shoulders of an ambush section.
    const fog = !phase && this.s.parallax.hasNebula;
    if (fog || this.mist) {
      this.mist = fog;
      const { scale } = this.s.scene;
      const width = combatWidth(scale);
      for (const ship of ships) {
        if (ship.enemyType !== 'fighter' || !ship.active) continue;
        const x = ship.x / width,
          y = ship.y / scale.height;
        (ship as Fighter).inMist =
          fog &&
          (x < 0.5
            ? ((x - 0.08) / 0.11) ** 2 + ((y - 0.45) / 0.28) ** 2 < 1
            : ((x - 0.92) / 0.12) ** 2 + ((y - 0.42) / 0.25) ** 2 < 1);
      }
    }
    // The lens that bends starlight is the same mass that curves shots. Never spawn a second one.
    if (this.config.terrain === 'lens') {
      applyLensGravity(this.s, dt, ships, shots, incoming);
      return;
    }
    if (phase) {
      // A boss phase can replay one piece of cover, never a missed rescue or a survey.
      if (phase > this.arenaPhase && this.config.terrain !== 'calf' && this.config.terrain !== 'shadow') {
        this.clear();
        this.arenaPhase = phase;
        this.enter(this.config.terrain, phase % 2 ? -0.28 : 0.28);
      }
    } else if (!this.site) this.approach(this.config.terrain);
    if (!this.site) return;
    const { state } = this;
    const t = (state.elapsed += dt) * 0.001;
    if (t >= 10 || (state.startled && state.elapsed - state.startled >= 800)) return this.clear();
    const r = this.position(this.site, t);
    if (!this.arenaElapsed) {
      this.vent?.setVisible(false);
      this.s.landscape.siteLight?.(0);
      this.s.enemyPool.masked = false;
      this.s.collisionManager.solarShelter = false;
      return;
    }
    if (interactTerrainSite(this.s, this.site, r, dt, state, this.sprites, ink, ships, shots, incoming)) {
      this.arenaDisabled = true;
      this.clear();
    }
  }

  private approach(site: Site) {
    const { landmarks } = this.s.landscape;
    const point = landmarks[this.state.pass];
    const spare = this.state.pass - landmarks.length;
    // The low pass brings two sites of its own between the last survey and the boss.
    if (LOW_PASS_SITES.has(site) && this.s.landscape.ground?.down && spare >= 0 && spare < 2) {
      this.state.pass++;
      this.enter(site, spare ? -0.3 : 0.34);
      return;
    }
    if (point && this.s.levelManager.travelSeconds >= terrainTime(point.site.start, site === 'shadow')) {
      this.state.pass++;
      this.enter(this.state.pass === 2 && this.config.migration ? 'leviathan' : site, point.bearing);
    }
  }

  private enter(kind: Site, bearing: number) {
    const { state, s } = this;
    this.site = kind;
    this.arenaDisabled = false;
    state.absorbed = state.detonation = 0;
    state.elapsed = state.push = state.ride = state.velocity = state.startled = 0;
    this.bearing = bearing * (s.parallax.sky.mirrored ? -1 : 1);
    const hint = hints[kind];
    if (hint && state.pass === 1 && this.arenaPhase === 1)
      createShipLabel(s.scene, combatWidth(s.scene.scale) / 2, s.scene.scale.height * 0.42, hint, '#91ffdd', 2000);
    const [key, frame, color, , hp] = scenery[kind];
    state.pulse = kind === 'mirror' ? 0 : 1900;
    state.hp = hp;
    if (kind === 'calf' && s.director.freed & (1 << (state.pass - 1))) state.hp = 0;
    const fallback = key === 'passage' && !s.scene.textures.exists(key);
    const emission = kind === 'aurora' || kind === 'storm';
    this.object
      .setVisible(true)
      .setTexture(fallback ? 'transit' : key, fallback ? '0' : frame)
      .setRotation(0)
      .setBlendMode(emission ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL)
      .setFlipX(kind === 'leviathan' && this.bearing < 0)
      .setDepth(emission ? -8 : 1.7)
      .setTint(kind === 'shadow' || kind === 'prism' || kind === 'storm' ? color : s.parallax.sky.tint);
    this.light.setVisible(true).setTint(color);
  }

  private position(kind: Site, t: number) {
    const { state, s } = this;
    const [, , , radius] = scenery[kind];
    const width = combatWidth(s.scene.scale);
    const { height } = s.scene.scale;
    const progress = t * 0.1;
    const side = Math.sign(this.bearing);
    const air = kind === 'aurora' || kind === 'storm';
    const scale = Math.min(1, width / 460);
    const r = radius * (air ? 1 : Math.max(0.75, scale) * (0.78 + progress * 0.36));
    // Cross the flight plane with the same bearing and direction as the passing structures.
    const x = width * 0.5 + this.bearing * Math.min(width, 1000) * (1.12 - progress * 1.75);
    const y =
      height * (progress * 1.2 - 0.1) - state.push - (state.startled ? (state.elapsed - state.startled) * 0.26 : 0);
    const obj = this.object.setPosition(x, y);
    const fade = Math.min(1, t, 10 - t, state.startled ? 1 - (state.elapsed - state.startled) / 800 : 1);
    if (kind === 'shadow') {
      obj.setAlpha(0.96 * fade);
      // A passing structure shields the side facing away from the sector sun.
      const { landmarks, sun } = s.landscape;
      const station = landmarks[state.pass - 1];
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
    const angle = rotorAngle(t);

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
        .setVisible(state.hp > 0);
      if (t >= 0.75 && state.pulse === 1900 && state.hp > 0) {
        state.pulse = 0;
        createShipLabel(s.scene, x, y + 55, 'BREAK THE CLAMP', '#ffd887');
      }
    }
    // Preserve the interactive clamp at full strength while the creature recedes under a pickup.
    let opacity = air ? 0.6 : 0.96;
    if (kind === 'calf' || kind === 'leviathan') {
      opacity = 0.8;
      for (const pickup of s.powerUpGroup.children as Set<Phaser.Physics.Arcade.Sprite>) {
        if (pickup.active)
          opacity = Math.min(opacity, Phaser.Math.Clamp(Math.hypot(pickup.x - x, pickup.y - y) / span, 0.42, 0.8));
      }
    }
    if (kind === 'nest') {
      const wake = s.player.y > y + 160 ? 1 - Math.abs(state.pulse - state.elapsed) / 750 : 0;
      obj.setTint(mixColor(s.parallax.sky.tint, 0xff9b73, wake));
      s.landscape.siteLight?.(Math.max(0, wake));
    }
    // Over the canyon the ground itself erupts. In orbit a drifting rock carries the vent.
    const { ground } = s.landscape;
    if (kind === 'vent' && ground?.down) {
      opacity = 0;
      ground.vent(x, y, r, fade * Math.min(1, (state.elapsed % VENT_PERIOD_MS) / VENT_CHARGE_MS));
    }
    obj.setAlpha(opacity * fade);
    this.light
      .setPosition(x, y)
      .setDisplaySize(r * 3.1, r * 3.1)
      .setAlpha(0.23 * fade);
    return r;
  }
}
