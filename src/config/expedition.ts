import { EXPEDITION } from './sites';
import { createStoredPreference } from '../storage/storedPreference';

export const campaignCleared = createStoredPreference('space-explorer.homecoming.v1', (value) => value === true);

export { EXPEDITION, type Flyby } from './sites';
export const FLYBY_SECONDS = 5;

// Keep the original JSON numbers. JS bitwise operators truncate the 42 discovery flags to 32 bits.
export function maxSurveys() {
  return 2 ** (EXPEDITION.length * 3) - 1;
}
export function surveyBit(level: number, index: number): number {
  return 2 ** ((level - 1) * 3 + index);
}
export function hasSurvey(mask: number, bit: number) {
  return Math.floor(mask / bit) % 2 === 1;
}
export function surveysFound(mask: number): number {
  let count = 0;
  for (let n = mask; n > 0; n = Math.floor(n / 2)) count += n % 2;
  return count;
}
