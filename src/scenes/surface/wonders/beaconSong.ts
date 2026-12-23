import { finds, greets, scatters } from '@/config/wonders/sandShip';
import { audioManager } from '@/systems/AudioManager';
import type { Visitor } from '@/systems/exploration/visitor';
import type { Light } from '../light';
import type { Voice } from './wonder';

const bell = (u: number) => Math.sin(Math.PI * Math.max(0, Math.min(1, u)));

/** Sand that streams, a hull that hums, a horn far down, and a school bell nobody rang. */
export function beaconSong(voice: Voice, chord: readonly number[], visitor: Visitor) {
  const hull = voice(210, 'sawtooth'),
    horn = voice(420, 'triangle'),
    sand = voice(2400, undefined, 0.5);
  const pitch = (note: number) => 440 * 2 ** (note / 12);
  let before = 0;
  // One note at a time, on the clock of the drive, so that a menu or the way home silences the rest.
  function ring(at: number, note: number, strength: number, pan: number) {
    if (!visitor.leaving && before < at && visitor.age >= at)
      audioManager.playDiscoveryNote(note, strength, 0, 'sine', pan);
  }
  function idle() {
    hull(0, 50);
    horn(0, 100);
    sand(0, 2000);
  }
  return {
    idle,
    update({ aura }: Light, now: number) {
      const { kind, age, presence } = visitor;
      if (!kind) {
        before = 0;
        return idle();
      }
      const pan = (aura.x - 0.5) * 1.3;
      const whole = kind === 'descent';
      const here = whole ? bell((age - 4) / 34) : 0;
      hull(0.045 * here * presence, pitch(chord[0] - 24) * (1 + 0.002 * Math.sin(now * 0.8)), pan * 0.5);
      // The horn: two long calls when it greets, one when it goes.
      const call = whole
        ? Math.max(bell((age - greets) / 2.2), bell((age - greets - 2.8) / 3.4), 0.6 * bell((age - scatters - 2) / 5))
        : 0;
      horn(0.075 * call * presence, pitch(chord[0] - (age > greets + 2.6 ? 12 : 17)), pan);
      const blow = whole
        ? 0.35 * here + 0.65 * bell((age - scatters) / 10)
        : kind === 'ripple'
          ? bell((age - 2) / 8) * 0.4
          : 0;
      sand(0.05 * blow * (0.8 + 0.2 * Math.sin(now * 1.7)) * presence, 1900 + 500 * Math.sin(now * 0.5), pan);
      if (kind === 'ripple') for (let i = 0; i < 3; i++) ring(1.3 + i * 1.3, chord[i] + 12, 0.16, pan);
      else if (kind === 'gaze') {
        for (let i = 0; i < 4; i++) ring(2.5 + i * 2, chord[i % 2] + 12, 0.1, pan);
        ring(12.5, chord[2] + 12, 0.2, 0);
      } else if (whole) {
        // The windows go on, deck by deck.
        for (let i = 0; i < 9; i++)
          ring(finds - 1.5 + i * 0.62, chord[(i * 2) % 3] + 12 + 12 * (i % 2), 0.11, -0.5 + i * 0.12);
        for (let i = 0; i < 4; i++) ring(scatters + 1 + i * 1.8, chord[2 - (i % 3)] + 12, 0.18 - 0.03 * i, pan);
      } else for (let i = 0; i < 3; i++) ring(7.4 + i * 1.3, chord[i] + 12, 0.1, pan);
      before = age;
    },
  };
}
