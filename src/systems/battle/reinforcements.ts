import type { LevelConfig } from '@/config/LevelsConfig';
import { filmImage } from '@/scenes/passage/vista';
import type { Sector } from '@/scenes/gameScene/gameplaySession';
import type { Boss } from '@/entities/enemies/Boss';
import type { EnemyBullet } from '@/entities/EnemyBullet';
import { getBackgroundMotion } from '@/config/motionSettings';
import { rescued } from '../narrative/consequences';
import { surveysFound } from '@/config/expedition';
import { getPlayerState } from '../PlayerState';
import { audioManager } from '../AudioManager';
import { createShipLabel } from '../effects/ephemeralOverlayTweens';

// A single fly-through. An escort screens its own lane, the adult breaks a hardpoint.
export function reinforcements(s: Sector, support: NonNullable<LevelConfig['support']> | 'meridian') {
  const { scene, player, effectsManager } = s;
  const { freed = 0, rescues = 0, surveys = 0 } = getPlayerState(scene.registry);
  const glide = getBackgroundMotion() === 'glide';
  const count = support === 'fleet' ? Math.min(8, surveysFound(rescues) + Math.floor(surveysFound(surveys) / 10)) : 0;
  const orison = s.campaign && support === 'fleet' && rescued(rescues, 9);
  const meridian =
    support === 'meridian'
      ? scene.add.image(0, 0, 'transit', '0').setDepth(1.3).setVisible(false).setTint(0x9bfffa)
      : null;
  const fleet = Array.from({ length: count }, (_, i) =>
    (orison && !i ? scene.add.image(0, 0, 'transit', '0').setScale(0.83) : scene.add.image(0, 0, 'helper-ship'))
      .setDepth(1.3)
      .setVisible(false)
      .setTint(0x9fe5ff)
  );
  const adult = surveysFound(freed) >= 2 ? filmImage(scene, 3, -4).setVisible(false).setTint(0x81ffeb) : null;
  let arrival = 0,
    song = 0,
    hit = false;
  return (boss: Boss, dt: number, shots: EnemyBullet[]) => {
    const { width: w, height: h } = scene.scale;
    if (meridian) {
      if (boss.phase < 2 || arrival >= 4200) return;
      if (!arrival) {
        s.calls?.post('meridianAid', 5000, true);
        createShipLabel(scene, player.x, player.y, 'MERIDIAN • COVER', '#94ffe8');
      }
      arrival += dt;
      const t = arrival / 4200;
      const x = glide ? w * (0.08 + t * 0.84) : w * 0.5;
      const y = h * (glide ? 0.66 - 0.1 * Math.sin(t * Math.PI) : 0.55);
      meridian
        .setVisible(t < 1)
        .setPosition(x, y)
        .setAngle(glide ? 36 + 55 * t : 65)
        .setAlpha(Math.max(0, Math.min(1, t * 8, (1 - t) * 8)));
      for (const b of shots)
        if (b.active && Math.abs(b.x - x) < 74 && Math.abs(b.y - y) < 50) {
          effectsManager.createGrazeSpark(b.x, b.y);
          b.kill();
        }
      return;
    }
    if (count && boss.phase >= 2 && arrival < 6000) {
      if (!arrival && orison) s.calls?.post('orisonAid', 6000, true);
      if (!arrival) createShipLabel(scene, w / 2, h * 0.33, 'KESTREL • ALL WINGS IN', '#a2fffe');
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
    if (!adult || boss.phase < (support === 'leviathan' ? 2 : 3) || song >= 5200) return;
    if (!song) {
      audioManager.playDiscoveryNote(-17, 1);
      createShipLabel(scene, w / 2, h * 0.42, 'THE MIGRATION ANSWERS', '#87ffe6');
    }
    song += dt;
    const t = song / 5200;
    const size = Math.min(840, Math.min(w, h) * 1.24);
    adult
      .setVisible(t < 1)
      .setPosition(glide ? w * (1.12 - 1.25 * t) : w * 0.6, h * 0.32)
      .setAngle(-27)
      .setDisplaySize(size, size)
      .setAlpha(Math.max(0, Math.min(0.58, t * 2.8, (1 - t) * 3)));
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
