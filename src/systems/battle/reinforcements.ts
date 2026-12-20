import { network } from '@/config/discoveries';
import { combatWidth } from '@/utils/flightFrame';
import type { LevelConfig } from '@/config/LevelsConfig';
import { filmImage } from '../flight/filmSprites';
import type { ReinforcementsContext } from './contracts';
import type { Boss } from '@/entities/enemies/Boss';
import type { EnemyBullet } from '@/entities/EnemyBullet';
import { clearShots } from './fields';
import { getBackgroundMotion } from '@/config/motionSettings';
import { surveysFound } from '@/config/expedition';
import { getPlayerState } from '../PlayerState';
import { audioManager } from '../AudioManager';
import { createShipLabel } from '../effects/ephemeralOverlayTweens';

// A single fly-through. An escort screens its own lane, the adult breaks a hardpoint.
export function reinforcements(s: ReinforcementsContext, support: NonNullable<LevelConfig['support']> | 'meridian') {
  const { scene, player, effectsManager } = s;
  const { freed = 0, rescues = 0, surveys = 0, korven, ferry, fieldwork } = getPlayerState(scene.registry);
  // One vote per repaired world on this run, even if both the relay and station work.
  let linked = support === 'fleet' && (fieldwork?.claims.filter((mask) => mask & network).length ?? 0) >= 3;
  const glide = getBackgroundMotion() === 'glide';
  const lark = support === 'fleet' && ferry === 'safe';
  const count = support === 'fleet' ? Math.min(8, surveysFound(rescues) + Math.floor(surveysFound(surveys) / 10)) : 0;
  const ace =
    support === 'fleet' && korven === 'ally'
      ? scene.add.image(0, 0, 'fighter-texture', '1').setDepth(2.4).setTint(0xffaf68).setFlipY(true).setVisible(false)
      : null;
  let dash = 0;
  const orison = support === 'fleet' && s.director.orison;
  const ferryShip =
    support === 'meridian' || lark
      ? scene.add
          .image(0, 0, 'transit', '0')
          .setDepth(1.3)
          .setVisible(false)
          .setTint(lark ? 0xffe6a8 : 0x9bfffa)
      : null;
  const fleet = Array.from({ length: count }, (_, i) =>
    (orison && !i ? scene.add.image(0, 0, 'transit', '0').setScale(0.83) : scene.add.image(0, 0, 'helper-ship'))
      .setDepth(1.3)
      .setVisible(false)
      .setTint(0x9fe5ff)
  );
  const adult = surveysFound(freed) >= 2 ? filmImage(scene, 3, -4).setVisible(false).setTint(0x81ffeb) : null;
  let crossing = 0,
    arrival = 0,
    song = 0,
    hit = false;
  return (boss: Boss, dt: number, shots: EnemyBullet[]) => {
    const w = combatWidth(scene.scale);
    const { height: h } = scene.scale;
    if (linked && boss.phase === 4 && boss.nextPattern === 'wall' && player.isAlive) {
      linked = false;
      boss.redirectVolley(null);
      effectsManager.createSurgePulse(boss.x, boss.y);
      createShipLabel(scene, w / 2, h * 0.48, 'RELAY NETWORK • WALL JAMMED', '#a2fffe', 2200);
    }
    if (ace && boss.phase >= 3 && dash < 4800) {
      if (!dash) {
        s.calls?.post('debt', 8000, true);
        createShipLabel(scene, player.x, player.y, 'KORVEN • COVER', '#ffbc82');
      }
      const t = (dash += dt) / 4800;
      const x = glide ? w * (0.5 + 0.36 * Math.sin(2 * Math.PI * t)) : w * 0.5;
      ace
        .setVisible(t < 1)
        .setPosition(x, h * (glide ? 1.06 - t * 1.14 : 0.43))
        .setAlpha(Math.max(0, Math.min(1, t * 9, 9 * (1 - t))))
        .setAngle(glide ? 38 * Math.cos(2 * Math.PI * t) : 0);
      if (t < 1 && clearShots(shots, ace, 88)) effectsManager.createGrazeSpark(ace.x, ace.y);
    }
    if (ferryShip && (lark || boss.phase >= 2) && crossing < 4200) {
      if (!crossing) {
        if (!lark) s.calls?.post('meridianAid', 5000, true);
        createShipLabel(scene, player.x, player.y, lark ? 'LARK • COVER' : 'MERIDIAN • COVER', '#94ffe8');
      }
      crossing += dt;
      const t = crossing / 4200;
      const x = glide ? w * (0.08 + t * 0.84) : w * 0.5;
      const y = h * (glide ? 0.66 - 0.1 * Math.sin(t * Math.PI) : 0.55);
      ferryShip
        .setVisible(t < 1)
        .setPosition(x, y)
        .setAngle(glide ? 36 + 55 * t : 65)
        .setAlpha(Math.max(0, Math.min(1, t * 8, (1 - t) * 8)));
      for (const b of shots)
        if (b.active && Math.abs(b.x - x) < 74 && Math.abs(b.y - y) < 50) {
          effectsManager.createGrazeSpark(b.x, b.y);
          b.kill();
        }
    }
    if (support === 'meridian') return;
    if (count && boss.phase >= 2 && arrival < 6000) {
      if (!arrival && orison) s.calls?.post('orisonAid', 6000, true);
      if (!arrival)
        createShipLabel(scene, w / 2, h * 0.33, orison ? 'ORISON • ON STATION' : 'KESTREL • ALL WINGS IN', '#a2fffe');
      arrival += dt;
      for (const [i, wing] of fleet.entries()) {
        const t = (arrival - i * 120) / 5000;
        wing.setVisible(t > 0 && t < 1);
        if (!wing.visible) continue;
        wing
          .setPosition((w * (i + 1)) / (count + 1), h * (glide ? 1.06 - 1.15 * t : 0.55))
          .setAlpha(Math.min(1, t * 9, (1 - t) * 9));
        for (const b of shots)
          if (b.active && Math.abs(wing.x - b.x) < 32 && Math.abs(wing.y - b.y) < 22) {
            effectsManager.createGrazeSpark(b.x, b.y);
            b.kill();
          }
      }
    }
    if (!adult || (ace && dash < 4800) || boss.phase < (support === 'leviathan' ? 2 : 3) || song >= 5200) return;
    if (!song) {
      audioManager.playDiscoveryNote(-17, 1);
      createShipLabel(scene, w / 2, h * 0.42, 'THE RESCUED FAMILY RETURNS', '#87ffe6');
    }
    song += dt;
    const t = song / 5200;
    const size = Math.min(540, Math.min(w, h) * 0.62);
    adult
      .setVisible(t < 1)
      .setPosition(glide ? w * (1.12 - 1.35 * t) : w * 0.28, h * (glide ? 0.57 - 0.35 * Math.sin(Math.PI * t) : 0.39))
      .setAngle(-27)
      .setDisplaySize(size, size)
      .setAlpha(Math.max(0, Math.min(0.42, t * 2.8, (1 - t) * 3)));
    if (!hit && t >= 0.42 && boss.vulnerable && player.isAlive) {
      hit = true;
      for (const b of shots) if (b.active) b.kill();
      effectsManager.createSurgePulse(boss.x, boss.y);
      audioManager.playDiscoveryNote(-5, 1);
      boss.siphoning = false;
      boss.takeDamage(
        Math.min(Math.ceil(boss.maxHp * 0.12), Math.max(0, boss.hp - 1)),
        boss.x + (boss.batteryLost ? -25 : 25) * boss.hullScale
      );
    }
  };
}
