import type { BossConfig, LevelConfig, BossShotPattern } from './LevelsConfig';
import { getGameplayDifficultyTier, type GameplayDifficultyTier } from './gameplayDifficulty';

// Keep authored wind-ups, first attacks and quiet sections. Later phases add one
// answer to a familiar pattern instead of multiplying the entire projectile field.
function reinforce(boss: BossConfig, pressure: number): BossConfig {
  const phases = boss.phases.map((phase, i) => {
    const final = i === boss.phases.length - 1;
    const attacks = phase.attacks.map((attack, index) => {
      const pace = pressure * (final ? 1 : i ? 0.76 : 0.45);
      const cooldownMs = Math.min(attack.cooldownMs, Math.max(680, Math.round(attack.cooldownMs * (1 - pace))));
      if (
        final &&
        index === 0 &&
        pressure >= 0.14 &&
        !boss.twin &&
        phase.style !== 'gemini' &&
        !boss.phases.some((p) => p.attacks.some((a) => a.volley.some((v) => v.kind === 'summon')))
      ) {
        const escort: BossShotPattern = { kind: 'summon', escorts: ['fighter'], onVolleys: 'even' };
        return { ...attack, cooldownMs, volley: [...attack.volley, escort] };
      }
      const shot = attack.volley[0];
      if (
        !final ||
        index !== 1 ||
        attack.volley.length !== 1 ||
        attack.shielded ||
        !shot ||
        !['arc', 'spiral', 'aimedArc'].includes(shot.kind)
      )
        return { ...attack, cooldownMs };
      const response: BossShotPattern = {
        kind: 'aimedBurst',
        shots: pressure > 0.2 ? 4 : 2,
        intervalMs: 185,
        speed: 0.94,
        originY: 26,
      };
      return { ...attack, cooldownMs, volley: [shot, response] };
    });
    return { ...phase, attacks };
  });
  return { ...boss, phases, ...(boss.twin ? { twin: reinforce(boss.twin, pressure) } : {}) };
}

export function tuneSector(
  config: LevelConfig,
  level: number,
  tier: GameplayDifficultyTier = getGameplayDifficultyTier()
): LevelConfig {
  if (tier === 'low') return config;
  const intensity = Math.min(0.32, level * 0.012 + (tier === 'nightmare' ? 0.21 : tier === 'high' ? 0.12 : 0.045));
  const sections = config.sections.map((section) => {
    if (section.phase === 'intro' || section.phase === 'boss-approach') return section;
    const rate = section.spawnRateMultiplier ?? config.spawnRateMultiplier;
    return {
      ...section,
      spawnRateMultiplier: rate * (1 + intensity),
      waves: section.waves?.map((w) => {
        if (
          w.type === 'scout' &&
          w.count >= 4 &&
          w.formation !== 'wall' &&
          level >= 2 &&
          (tier !== 'normal' || section.phase === 'climax')
        )
          return { ...w, type: 'fighter' as const, count: Math.max(3, w.count - 1) };
        return w;
      }),
    };
  });
  return config.boss ? { ...config, sections, boss: reinforce(config.boss, intensity) } : { ...config, sections };
}
