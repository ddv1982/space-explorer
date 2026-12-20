import { charted, readAtlas } from '@/config/atlas';
import type { PlayerStateData } from '@/systems/PlayerState';

export function landingSites(level: number, state?: PlayerStateData) {
  const index = level - 1;
  const atlas = readAtlas();
  const mask = state ? (state.fieldwork?.claims[index] ?? 0) : atlas.all[index];
  const ports = atlas.ports[index] | charted(mask);
  return { mask, ports, rows: ([0, 1, 2] as const).filter((i) => ports & (1 << i)) };
}

// The storm moves within its region, not the landing corridor.
export function landingTargets(model: { radius: number; latitude: number }) {
  const radius = Math.min(0.415, model.radius * 0.5);
  return [
    [0.66, 0.35],
    [0.5 - Math.cos(model.latitude) * radius, 0.5 - Math.sin(model.latitude) * radius],
    [0.46, 0.75],
  ];
}
