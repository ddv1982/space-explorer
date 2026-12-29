import { audioManager } from '@/systems/AudioManager';
import type { Visitor } from '@/systems/exploration/visitor';

export const bell = (u: number) => Math.sin(Math.PI * Math.max(0, Math.min(1, u)));
export const pitch = (note: number) => 440 * 2 ** (note / 12);

// Schedule on the drive clock, not the audio clock: a menu or a farewell silences the rest.
export function songClock(visitor: Visitor, highChord?: readonly number[]) {
  const clock = {
    before: 0,
    ring(at: number, note: number, strength: number, pan: number) {
      if (!visitor.leaving && clock.before < at && visitor.age >= at)
        audioManager.playDiscoveryNote(highChord ? highChord[note] + 12 : note, strength, 0, 'sine', pan);
    },
  };
  return clock;
}
