import type { BossConfig, LevelConfig } from '@/config/LevelsConfig';
import type { Voyage } from './modes';

// Keep the opening warning and the choreography inside each attack. Never mutate the shared campaign.
function remix(boss: BossConfig, pressure: number): BossConfig {
  const phases = boss.phases.map((phase) => {
    const attacks = phase.attacks.map((a) => {
      const cooldownMs = Math.max(550, Math.round(a.cooldownMs * (1 - pressure)));
      const solo = a.volley.length === 1 && a.volley[0].kind === 'spiral' && !a.volley[0].mirrored;
      if (!solo || pressure < 0.08) return { ...a, cooldownMs };
      // A narrow answer follows a slow spiral. Both use the same visible wind-up.
      return {
        ...a,
        cooldownMs,
        volley: [...a.volley, { kind: 'aimedBurst' as const, shots: 2, intervalMs: 185, speed: 0.92, originY: 24 }],
      };
    });
    if (attacks.length > 2) attacks.push(...attacks.splice(1, 1));
    return { ...phase, attacks };
  });
  return { ...boss, phases, ...(boss.twin ? { twin: remix(boss.twin, pressure) } : {}) };
}
export function expeditionLevel(config: LevelConfig, v?: Voyage): LevelConfig {
  if (!v || v.mode === 'daily') return config;
  const pressure = v.mode === 'plus' ? 0.09 : Math.min(0.18, 0.012 * v.leg);
  const sections = config.sections.map((section) => ({
    ...section,
    waves: section.waves?.map((w) => {
      if (w.count < 3 || w.type === 'swarm' || w.type === 'courier') return w;
      return { ...w, lane: 6 - (w.lane ?? 3), aceCount: Math.max(w.aceCount ?? 0, 1) };
    }),
  }));
  const tuned = { sections, spawnRateMultiplier: config.spawnRateMultiplier * (1 + pressure) };
  if (!config.boss) return { ...config, ...tuned };
  return { ...config, ...tuned, boss: remix(config.boss, pressure) };
}
