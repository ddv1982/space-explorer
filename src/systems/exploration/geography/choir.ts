import { ease } from '../../flight/passage';
import type { Journey } from '../journey';

// Use the same smoothed speed for the visible rise and the changing pitch.
// The three notes are played in a different order than their physical heights.
export function crystalRise(journey: Journey, i: number) {
  const { rover } = journey;
  const offset = journey.plan.steps[i][0];
  return (122 + offset * 0.14) * Math.abs(rover.lookAhead) * ease(1 - Math.abs(rover.x - journey.heart - offset) / 360);
}
