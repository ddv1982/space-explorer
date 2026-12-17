import type { Surface } from '@/config/surfaces';

export const hours = ['Dawn', 'Day', 'Dusk', 'Night'];
export const phase = (hour: number) => Math.floor((hour + 3) / 6 + 3) % 4;

export const hourForPhase = (index: number) => ((index + 1) * 6) % 24;
export const nextHour = (hour: number) => hourForPhase(phase(hour) + 1);

// A front wakes up on approach from either side. Leaving and coming back
// preserves the strongest signal. Only reaching its heart earns the claim.
export function fieldTrip(world: Surface, x: number, restored: boolean) {
  let progress = restored ? 1 : 0;
  return {
    plan: world.front,
    x,
    get progress() {
      return progress;
    },
    approach(position: number, listening = true) {
      if (progress === 1) return false;
      progress = Math.max(progress, Math.min(listening ? 1 : 0.9, (600 - Math.abs(position - x)) / 450));
      return progress === 1;
    },
  };
}
export type FieldTripState = ReturnType<typeof fieldTrip>;
