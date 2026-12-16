import { trips, type Observation } from '@/config/fieldTrips';
import type { Surface } from '@/config/surfaces';
import type { Rover } from './rover';

export const hours = ['Dawn', 'Day', 'Dusk', 'Night'];
export const phase = (hour: number) => Math.floor((hour + 3) / 6 + 3) % 4;

export const hourForPhase = (index: number) => ((index + 1) * 6) % 24;
export const nextHour = (hour: number) => hourForPhase(phase(hour) + 1);

function ready(action: Observation, rover: Rover, hour: number) {
  const speed = Math.abs(rover.speed);
  switch (action) {
    case 'listen':
      return true;
    case 'stop':
      return speed < 12;
    case 'glide':
      return speed >= 12 && speed <= rover.cruiseSpeed * 1.1;
    case 'boost':
      return speed > rover.cruiseSpeed * 1.2;
    case 'climb':
      return rover.altitude > 28;
    case 'descend':
      return rover.altitude < -5;
    default:
      return hours[phase(hour)].toLowerCase() === action;
  }
}

// The existing weather claim is the only durable state. An unfinished route
// can be retried freely, including after leaving the instrument to explore.
export function fieldTrip(world: Surface, station: number, restored: boolean) {
  const plan = trips[world.event];
  let step = restored ? plan.steps.length : 0;
  return {
    plan,
    get progress() {
      return step / plan.steps.length;
    },
    get x() {
      return station + (plan.steps[step]?.[0] ?? 0);
    },
    get clue() {
      return plan.steps[step]?.[2] ?? plan.result;
    },
    inRange(x: number) {
      return step < plan.steps.length && Math.abs(this.x - x) <= 96;
    },
    observe(rover: Rover, hour: number) {
      const current = plan.steps[step];
      if (!current || !this.inRange(rover.x) || !ready(current[1], rover, hour)) return 'retry';
      step++;
      return step === plan.steps.length ? 'restored' : 'next';
    },
  };
}
export type FieldTripState = ReturnType<typeof fieldTrip>;
