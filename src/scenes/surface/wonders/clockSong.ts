import { bows, footfalls, read, rounds } from '@/config/wonders/brassStrider';
import { audioManager } from '@/systems/AudioManager';
import type { Visitor } from '@/systems/exploration/visitor';
import type { Light } from '../light';
import type { Voice } from './wonder';

const bell = (u: number) => Math.sin(Math.PI * Math.max(0, Math.min(1, u)));

/** The city ticks. When it stops, only heavy steps are left, and then a clock that strikes for you. */
export function clockSong(voice: Voice, chord: readonly number[], visitor: Visitor) {
  const weight = voice(140, 'sine'),
    works = voice(520, 'triangle'),
    steam = voice(700, undefined, 0.5);
  const pitch = (note: number) => 440 * 2 ** (note / 12);
  let before = 0;
  // One note at a time, on the clock of the drive, so that a menu or the way home silences the rest.
  function ring(at: number, note: number, strength: number, pan: number) {
    if (!visitor.leaving && before < at && visitor.age >= at)
      audioManager.playDiscoveryNote(note, strength, 0, 'sine', pan);
  }
  function idle() {
    weight(0, 50);
    works(0, 200);
    steam(0, 200);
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
      let fall = 0;
      if (whole) for (const at of footfalls) if (age >= at) fall = Math.exp(-(age - at) * 3.4);
      weight(0.2 * fall * presence, pitch(chord[0] - 24) * (0.8 + 0.2 * fall), pan * 0.5);
      works(
        (whole ? 0.026 * aura.power : 0.004) * presence * (1 + 0.2 * Math.sin(now * 2.6)),
        pitch(chord[1] - 12),
        pan * 0.6
      );
      // It lets off steam as it bends down, and again as it rises.
      const breath = whole ? bell((age - bows + 1) / 3) + 0.7 * bell((age - 22) / 2.4) : 0;
      steam(0.09 * breath ** 2 * presence, 500 + 500 * breath, pan);
      if (kind === 'ripple')
        for (let i = 0; i < 6; i++)
          ring(0.8 + i * 1.6, chord[i % 2 ? 1 : 2] + 12, 0.2 - 0.02 * i, i % 2 ? 0.25 : -0.25);
      else if (whole) {
        // Three slow strokes, while it looks at you.
        for (let i = 0; i < 3; i++) ring(read - 2.6 + i * 1.3, chord[2 - i], 0.36, pan * 0.4);
        footfalls.forEach((at, i) => i > 3 && ring(at, chord[i % 2 ? 1 : 2] + 12, 0.24 - 0.02 * i, -0.2));
      } else rounds[kind].forEach((at, i) => ring(at, chord[i % 2 ? 1 : 2] + 12, 0.12, pan));
      before = age;
    },
  };
}
