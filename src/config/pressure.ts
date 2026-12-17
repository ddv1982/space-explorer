import type { PlayerUpgradeLevels } from './UpgradesConfig';
import type { BossAttackConfig, BossConfig, BossShotPattern, LevelConfig } from './LevelsConfig';
import { getGameplayDifficultyTier, type GameplayDifficultyTier } from './gameplayDifficulty';

// Measured once on launch. Concentrate the extra pressure on active sections,
// without changing damage, enemy health, reaction windows or attack patterns.
export function loadoutPressure(level: number, upgrades: PlayerUpgradeLevels, fieldKit: boolean) {
  if (level < 3) return 0;
  const { damage, fireRate, turrets, hp, shield } = upgrades;
  const power = damage + fireRate + turrets + (hp + shield) * 0.5 + (fieldKit ? 1 : 0);
  return Math.min(0.08, (level - 2) * 0.018, Math.max(0, power - 3) * 0.008);
}

function flankAttack(attack: BossAttackConfig, phase: number, position: number): BossAttackConfig {
  const shot = attack.volley[0];
  const right = (phase + position) % 2 === 0;
  if (shot.kind === 'aimedArc' && phase > 1 && position % 2 === 0)
    return { ...attack, anchor: { x: right ? 0.76 : 0.24, y: 120 } };
  if (shot.kind === 'spiral') return { ...attack, volley: [{ ...shot, degreesPerSecond: -shot.degreesPerSecond }] };
  if (shot.kind === 'arc' && !shot.lean && !shot.angle)
    return { ...attack, volley: [{ ...shot, lean: 12, leanEveryOther: true }] };
  if (shot.kind !== 'aimedArc' && shot.kind !== 'aimedBurst') return attack;
  return { ...attack, anchor: { x: right ? 0.69 : 0.31, y: 108 } };
}

// Keep authored wind-ups, first attacks and quiet sections. Later phases add one
// answer to a familiar pattern instead of multiplying the entire projectile field.
function reinforceBoss(boss: BossConfig, pressure: number, extra: number): BossConfig {
  const hasSummonVolley = boss.phases.some((phase) =>
    phase.attacks.some((attack) => attack.volley.some((pattern) => pattern.kind === 'summon'))
  );

  const phases = boss.phases.map((phase, phaseIndex) => {
    const isFinalPhase = phaseIndex === boss.phases.length - 1;
    const phaseScale = isFinalPhase ? 1 : phaseIndex > 0 ? 0.76 : 0.45;
    const pace = pressure * phaseScale + (isFinalPhase ? extra * 0.8 : 0);

    const attacks = phase.attacks.map((original, attackIndex) => {
      // Later rotations change the firing angle rather than adding density.
      // Keep entry volleys, shields, twin exchanges and authored lanes intact.
      const attack =
        phaseIndex > 0 &&
        attackIndex > 0 &&
        !boss.twin &&
        phase.style !== 'gemini' &&
        !original.anchor &&
        !original.shielded &&
        original.volley.length === 1
          ? flankAttack(original, phaseIndex, attackIndex)
          : original;
      const cooldownMs = Math.min(attack.cooldownMs, Math.max(680, Math.round(attack.cooldownMs * (1 - pace))));

      if (
        isFinalPhase &&
        attackIndex === 0 &&
        pressure >= 0.14 &&
        !boss.twin &&
        phase.style !== 'gemini' &&
        !hasSummonVolley
      ) {
        const escort: BossShotPattern = { kind: 'summon', escorts: ['fighter'], onVolleys: 'even' };
        return { ...attack, cooldownMs, volley: [...attack.volley, escort] };
      }

      const primaryShot = attack.volley[0];
      if (
        !isFinalPhase ||
        attackIndex !== 1 ||
        attack.volley.length !== 1 ||
        attack.shielded ||
        !primaryShot ||
        !['arc', 'spiral', 'aimedArc'].includes(primaryShot.kind)
      ) {
        return { ...attack, cooldownMs };
      }

      const followUpBurst: BossShotPattern = {
        kind: 'aimedBurst',
        shots: pressure > 0.2 ? 4 : 2,
        intervalMs: 185,
        speed: 0.94,
        originY: 26,
      };
      return { ...attack, cooldownMs, volley: [primaryShot, followUpBurst] };
    });

    return { ...phase, attacks };
  });

  return { ...boss, phases, ...(boss.twin ? { twin: reinforceBoss(boss.twin, pressure, extra) } : {}) };
}

export function tuneSector(
  config: LevelConfig,
  level: number,
  tier: GameplayDifficultyTier = getGameplayDifficultyTier(),
  extra = 0
): LevelConfig {
  if (tier === 'low') return config;

  const tierOffset = tier === 'nightmare' ? 0.21 : tier === 'high' ? 0.12 : 0.045;
  const intensity = Math.min(0.32, level * 0.012 + tierOffset);

  const sections = config.sections.map((section) => {
    if (section.phase === 'intro' || section.phase === 'boss-approach') return section;

    const baseRate = section.spawnRateMultiplier ?? config.spawnRateMultiplier;
    const waves = section.waves?.map((wave) => {
      if (
        wave.type === 'scout' &&
        wave.count >= 4 &&
        wave.formation !== 'wall' &&
        level >= 2 &&
        (tier !== 'normal' || section.phase === 'climax')
      ) {
        return { ...wave, type: 'fighter' as const, count: Math.max(3, wave.count - 1) };
      }
      return wave;
    });

    return {
      ...section,
      spawnRateMultiplier:
        baseRate * (1 + intensity) * (section.phase === 'build' || section.phase === 'climax' ? 1 + extra : 1),
      waves,
    };
  });

  return config.boss
    ? { ...config, sections, boss: reinforceBoss(config.boss, intensity, extra) }
    : { ...config, sections };
}
