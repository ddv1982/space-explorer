import { surveysFound } from '@/config/expedition';
import { combatWidth } from '@/utils/flightFrame';
import Phaser from 'phaser';
import type { Bullet } from '@/entities/Bullet';
import type { EnemyBullet } from '@/entities/EnemyBullet';
import type { EnemyBase } from '@/entities/enemies/EnemyBase';
import { createShipLabel } from '../effects/ephemeralOverlayTweens';
import { damageEnemy, grantBattleShield } from './actions';
import type { TerrainContext } from './contracts';
import { bend, clearShots, deflect, inBelt, near, sweepRotor } from './fields';
import { drawShieldCharge } from './markers';
import type { Site } from './scenery';

export interface TerrainSiteState {
  pass: number;
  elapsed: number;
  hp: number;
  velocity: number;
  startled: number;
  pulse: number;
  ride: number;
  push: number;
  absorbed: number;
  detonation: number;
}

export interface TerrainSiteSprites {
  readonly object: Phaser.GameObjects.Image;
  readonly light: Phaser.GameObjects.Image;
  readonly clamp?: Phaser.GameObjects.Image;
  readonly vent?: Phaser.GameObjects.Image;
}

export function applyLensGravity(
  s: TerrainContext,
  dt: number,
  ships: readonly EnemyBase[],
  shots: Bullet[],
  incoming: EnemyBullet[]
): void {
  const lens = s.parallax.optics?.lens;
  if (!lens) return;
  const radius = lens.displayWidth * 0.34;
  bend(shots, lens, radius, dt, 'gravity', 'friendly');
  bend(incoming, lens, radius, dt, 'gravity', 'incoming');
  if (!s.campaign) return;
  for (const ship of ships) {
    if (!ship.active || ship.order?.retreat || ship.order?.yielding || !near(ship, lens, radius)) continue;
    const pull = Phaser.Math.Clamp((lens.x - ship.x) * 1.6, -95, 95);
    ship.x = Phaser.Math.Clamp(ship.x + (pull * dt) / 1000, 18, combatWidth(s.scene.scale) - 18);
  }
}

function updateBeltField(
  s: TerrainContext,
  kind: 'aurora' | 'storm',
  r: number,
  dt: number,
  state: TerrainSiteState,
  sprites: TerrainSiteSprites,
  ink: Phaser.GameObjects.Graphics,
  shots: Bullet[],
  incoming: EnemyBullet[]
): void {
  const { scene, player, enemyPool, shipSystems } = s;
  const obj = sprites.object;
  const slope = Math.tan(obj.rotation);
  const riding = player.isAlive && inBelt(player, obj, slope, r);
  const storm = kind === 'storm';
  const direction = Math.sign(slope);
  if (storm) {
    if (s.campaign) enemyPool.masked = riding;
    // The arrows follow the shear. Boost thrust with the current, never a coast or a reversal.
    for (let i = -1; i <= 1; i++) {
      const dx = obj.displayWidth * 0.28 * i;
      const x = obj.x + dx,
        y = obj.y + slope * dx;
      ink
        .lineStyle(2, 0xd7e9ff, 0.82)
        .lineBetween(x - direction * 10, y - 10, x, y)
        .lineBetween(x - direction * 10, y + 4, x, y);
    }
    if (riding && player.thrustX * direction > 0 && player.body!.velocity.x * direction > 0)
      player.setVelocityX(player.body!.velocity.x + direction * dt * 0.52);
    for (const b of shots) if (b.active && inBelt(b, obj, slope, r)) deflect(b, direction * dt * 0.54, true);
  }
  if (riding) {
    sprites.light.setAlpha(0.84);
    if (kind === 'storm') {
      sprites.light.setPosition(player.x, player.y).setDisplaySize(116, 88);
      shipSystems.adjustCharge(dt * 0.00028);
    }
    if (kind === 'aurora') {
      state.ride += dt;
      if (state.ride > 0) drawShieldCharge(ink, player.x, player.y - 36, state.ride / 700);
      if (state.ride >= 700) {
        state.ride = -Infinity;
        s.landscape.reflectSite?.(player.x, player.y, obj.rotation);
        createShipLabel(scene, obj.x, obj.y, grantBattleShield(s) ? 'SHIELD +1' : 'SHIELD FULL', '#8afada');
      }
    }
  }
  for (const b of incoming) {
    if (!b.active) continue;
    if (inBelt(b, obj, slope, r)) b.kill();
    else if (storm && inBelt(b, obj, slope, r * 1.65)) deflect(b, direction * dt * 0.54, false);
  }
}

export const VENT_PERIOD_MS = 3000;
export const VENT_CHARGE_MS = 2100;

function updateVentEruption(
  s: TerrainContext,
  r: number,
  state: TerrainSiteState,
  sprites: TerrainSiteSprites,
  ships: readonly EnemyBase[]
): void {
  const obj = sprites.object;
  const { x, y } = obj;
  const phase = state.elapsed % VENT_PERIOD_MS;
  const hot = phase > VENT_CHARGE_MS;
  const range = r * 1.65;
  const charge = Math.min(1, phase / VENT_CHARGE_MS);
  s.landscape.siteLight?.(hot ? 1 : charge * 0.66);
  sprites.vent
    ?.setVisible(true)
    .setPosition(x, y - r * 0.45)
    .setDisplaySize(r * 3, r * (0.58 + charge * 1.4))
    .setAlpha(charge * Math.min(1, state.elapsed / 1000, (10_000 - state.elapsed) / 1000));
  sprites.light
    .setDisplaySize(range * 4, range * 3.6)
    .setAlpha(hot ? 1 : charge * (0.82 + 0.18 * Math.cos(charge * Math.PI * 4)));
  obj.setTint(Phaser.Display.Color.GetColor(255, 255 - 95 * charge, 255 - 170 * charge));

  if (!hot) return;
  if (near(s.player, obj, range)) s.collisionManager.hitByEruption();
  if (state.elapsed >= state.pulse) {
    state.pulse = state.elapsed + 2000;
    s.effectsManager.createExplosion(x, y, 1);
    for (const ship of ships) if (ship.active && near(ship, obj, range)) damageEnemy(s, ship, 5);
  }
}

function updateDestructibleStructure(
  s: TerrainContext,
  kind: 'ruin' | 'sail' | 'rotor',
  r: number,
  state: TerrainSiteState,
  sprites: TerrainSiteSprites,
  ships: readonly EnemyBase[],
  shots: Bullet[],
  incoming: EnemyBullet[]
): boolean {
  const obj = sprites.object;
  const { x, y } = obj;
  clearShots(incoming, obj, r);
  if (kind === 'sail') {
    // Let touch pilots fly beneath the canopy without autofire destroying their shelter.
    const sheltered = s.player.isAlive && near(s.player, obj, r * 1.55);
    s.collisionManager.solarShelter = sheltered;
    if (sheltered) {
      if (!state.ride) createShipLabel(s.scene, x, y, 'FLARE SHELTER', '#9dffe2');
      state.ride = 1;
      sprites.light.setAlpha(0.82);
      return false;
    }
  }
  for (const b of shots) {
    if (!b.active || !near(b, obj, r) || !b.registerHit(obj)) continue;
    s.effectsManager.createSparkBurst(b.x, b.y);
    state.hp -= s.player.damage;
    if (state.hp > 0) continue;
    s.effectsManager.createExplosion(x, y, 1.3);
    if (kind === 'ruin') {
      s.landscape.reflectSite?.(x, y, obj.rotation);
      if (s.campaign) s.director.mark('wrecks');
    }
    s.scoreManager.addScore(150);
    s.effectsManager.createScorePopup(x, y, 150);
    for (const ship of ships) if (ship.active && near(ship, obj, 190)) damageEnemy(s, ship, 10);
    clearShots(incoming, obj, 190);
    if (kind === 'sail') s.shipSystems.adjustCharge(0.18);
    return true;
  }
  return false;
}

function updateCalfRescue(
  s: TerrainContext,
  r: number,
  dt: number,
  state: TerrainSiteState,
  sprites: TerrainSiteSprites,
  shots: Bullet[],
  incoming: EnemyBullet[]
): void {
  const obj = sprites.object;
  const { x, y } = obj;
  clearShots(incoming, obj, r);
  bend(incoming, obj, r * 1.65, dt, 'repulsion', 'incoming');
  if (!state.hp) return;
  const clamp = sprites.clamp!;
  for (const b of shots) {
    if (!b.active || !near(b, clamp, 29) || !b.registerHit(clamp)) continue;
    s.effectsManager.createSparkBurst(b.x, b.y);
    state.hp = Math.max(0, state.hp - s.player.damage);
    if (state.hp) continue;
    clamp.setVisible(false);
    if (!s.director.freeCalf(1 << (state.pass - 1))) break;
    s.scoreManager.addScore(600);
    s.effectsManager.createSurgePulse(x, y);
    clearShots(incoming, obj, 260);
    createShipLabel(
      s.scene,
      x,
      y,
      surveysFound(s.director.freed) === 1 ? 'CALF FREE 1/2 · +600' : 'FAMILY WILL RETURN · +600',
      '#7fffe8'
    );
    state.startled = state.elapsed;
    break;
  }
}

function updateCoverHazard(
  s: TerrainContext,
  kind: 'ice' | 'wreck' | 'nest' | 'leviathan',
  r: number,
  dt: number,
  inside: boolean,
  state: TerrainSiteState,
  sprites: TerrainSiteSprites,
  ships: readonly EnemyBase[],
  shots: Bullet[],
  incoming: EnemyBullet[]
): boolean {
  const { scene, player, enemyPool, effectsManager } = s;
  const obj = sprites.object;
  const { x, y } = obj;

  if (kind === 'ice' || kind === 'wreck') {
    const intercepted = clearShots(incoming, obj, r);
    if (intercepted) {
      effectsManager.createShieldImpact(x, y);
      if (!state.absorbed && kind === 'ice') createShipLabel(scene, x, y, 'ICE COVER', '#9bfaff', 1500);
      state.absorbed += intercepted;
      if (kind === 'wreck') s.landscape.reflectSite?.(x, y, obj.rotation);
    }
    if (s.campaign && state.absorbed >= 3 && (state.detonation || state.elapsed < 8300)) {
      if (!state.detonation) {
        state.detonation = state.elapsed + 850;
        s.calls?.post(kind, 4050, true);
        createShipLabel(scene, x, y, kind === 'ice' ? 'ICE FRACTURE' : 'REACTOR HOT', '#ffdb93');
      }
      obj.setTint(kind === 'ice' ? 0xffffff : 0xff7846);
      sprites.light.setAlpha(0.85);
      if (state.elapsed >= state.detonation) {
        effectsManager.createExplosion(x, y, 1);
        clearShots(incoming, obj, 165);
        for (const ship of ships) if (ship.active && near(ship, obj, 165)) damageEnemy(s, ship, kind === 'ice' ? 3 : 9);
        return true;
      }
    }
  }

  if (kind === 'wreck') {
    if (inside) state.velocity = 285;
    state.push += state.velocity * dt * 0.001;
    state.velocity *= Math.exp(-dt * 0.00085);
    if (state.velocity > 70) s.landscape.reflectSite?.(x, y, obj.rotation, state.push);
    if (state.push > 30)
      for (const ship of ships)
        if (ship.active && near(ship, obj, r)) {
          damageEnemy(s, ship, 8);
          effectsManager.createExplosion(x, y, 0.8);
          return true;
        }
  }

  if (kind === 'nest' && state.elapsed >= state.pulse) {
    state.pulse += 2300;
    // Only hatch above the pilot, leaving time to dodge.
    if (player.y > y + 160) {
      let activeCount = 0;
      for (const ship of ships) {
        if (ship.active && ++activeCount >= 8) break;
      }
      if (activeCount < 8) enemyPool.spawnEnemy('swarmling', x, y);
    }
  }

  for (const b of shots) {
    if (!b.active || !near(b, obj, r) || !b.registerHit(obj)) continue;
    effectsManager.createSparkBurst(b.x, b.y);
    if (kind === 'wreck') {
      state.velocity = Math.min(460, state.velocity + 168);
      continue;
    }
    if (kind === 'leviathan') {
      // A startled creature sweeps the lane clear as it dives away.
      clearShots(incoming, obj, 200);
      effectsManager.pulseLight(x, y, 0x77ffe5, 310, 1.35, 550);
      state.startled = state.elapsed;
      break;
    }
    state.hp -= player.damage;
    if (state.hp <= 0) {
      effectsManager.createExplosion(x, y, 1);
      if (kind === 'nest') {
        s.scoreManager.addScore(350);
        effectsManager.createScorePopup(x, y, 350);
      }
      return true;
    }
  }
  return false;
}

/** Runs one frame of site interaction; returns true when the site is consumed and should clear. */
export function interactTerrainSite(
  s: TerrainContext,
  kind: Site,
  r: number,
  dt: number,
  state: TerrainSiteState,
  sprites: TerrainSiteSprites,
  ink: Phaser.GameObjects.Graphics,
  ships: readonly EnemyBase[],
  shots: Bullet[],
  incoming: EnemyBullet[]
): boolean {
  const { scene, player, enemyPool, effectsManager } = s;
  const obj = sprites.object;
  const inside = player.isAlive && near(player, obj, r);

  switch (kind) {
    case 'shadow': {
      const visible = s.landscape.landmarks[state.pass - 1].visible;
      const hidden = inside && visible;
      if (hidden && !enemyPool.masked) createShipLabel(scene, player.x, player.y, 'OFF RADAR', '#b6c8ff');
      enemyPool.masked = hidden;
      return false;
    }
    case 'aurora':
    case 'storm':
      updateBeltField(s, kind, r, dt, state, sprites, ink, shots, incoming);
      return false;
    case 'vent':
      updateVentEruption(s, r, state, sprites, ships);
      return false;
    case 'rotor':
      s.landscape.siteLight?.(1, obj.rotation);
      if (updateDestructibleStructure(s, kind, r, state, sprites, ships, shots, incoming)) return true;
      sweepRotor(obj, r, shots);
      sweepRotor(obj, r, incoming);
      return false;
    case 'ruin':
    case 'sail':
      if (kind === 'sail') s.landscape.siteLight?.(1);
      return updateDestructibleStructure(s, kind, r, state, sprites, ships, shots, incoming);
    case 'mirror': {
      const { x, y } = obj;
      const ready = state.elapsed >= state.pulse;
      s.landscape.siteLight?.(ready ? 1 : 0);
      if (ready) {
        const height = r * 0.7,
          split = (height * 215) / 558;
        ink
          .lineStyle(2, 0xaaf6ff, 0.9)
          .lineBetween(x, y, x - split, y - height)
          .lineBetween(x, y, x + split, y - height);
      }
      bend(incoming, obj, r, dt, 'repulsion', 'incoming');
      if (!ready) return false;
      for (const b of shots) {
        if (!b.active || !near(b, obj, r) || !b.registerHit(obj)) continue;
        state.pulse = state.elapsed + 240;
        effectsManager.createSparkBurst(b.x, b.y);
        for (const vx of [-215, 0, 215]) s.bulletPool.fire(b.x, obj.y - r - 6, vx, -558, {}, 'dart');
        break;
      }
      return false;
    }
    case 'calf':
      updateCalfRescue(s, r, dt, state, sprites, shots, incoming);
      s.landscape.siteLight?.(state.hp ? 1 : 0, sprites.clamp?.y);
      return false;
    case 'prism': {
      const { x, y } = obj;
      s.landscape.siteLight?.(1);
      ink
        .lineStyle(1.7, 0xc9ffec, 0.85)
        .lineBetween(x - r * 0.48, y + r * 0.48, x, y)
        .lineBetween(x, y, x - r * 0.19, y - r * 0.64)
        .lineBetween(x, y, x + r * 0.57, y - r * 0.2);
      bend(shots, obj, r, dt, 'repulsion', 'friendly');
      bend(incoming, obj, r, dt, 'repulsion', 'incoming');
      return false;
    }
    case 'ice':
      if (state.absorbed && s.campaign) {
        const { x, y } = obj;
        sprites.light.setAlpha(Math.min(0.8, 0.3 + 0.15 * state.absorbed));
        s.landscape.siteLight?.(Math.min(1, state.absorbed / 3));
        ink.lineStyle(2, state.detonation ? 0xffc98d : 0xb9f7ff, 0.88).lineBetween(x - r * 0.5, y - r * 0.48, x, y + 3);
        if (state.absorbed > 1) ink.lineBetween(x, y + 3, x + r * 0.43, y - 5);
        if (state.detonation) ink.lineBetween(x, y + 3, x - 6, y + r * 0.61);
      }
      return updateCoverHazard(s, kind, r, dt, inside, state, sprites, ships, shots, incoming);
    case 'wreck':
    case 'nest':
    case 'leviathan':
      return updateCoverHazard(s, kind, r, dt, inside, state, sprites, ships, shots, incoming);
  }
}
