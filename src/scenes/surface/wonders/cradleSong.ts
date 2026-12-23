import { arrives, leaves, looks, returns, slips } from '@/config/wonders/cloudRay';
import { audioManager } from '@/systems/AudioManager';
import type { Visitor } from '@/systems/exploration/visitor';
import type { Light } from '../light';
import type { Voice } from './wonder';

const bell = (u: number) => Math.sin(Math.PI * Math.max(0, Math.min(1, u)));

/** Wind under wide wings, a mother who hums, and a calf that you feel more than hear. */
export function cradleSong(voice: Voice, chord: readonly number[], visitor: Visitor) {
  const wind = voice(520, undefined, 0.6),
    mother = voice(300, 'triangle'),
    calf = voice(240, 'sine');
  const pitch = (note: number) => 440 * 2 ** (note / 12);
  let before = 0,
    heard = 0;
  // One note at a time, on the clock of the drive, so that a menu or the way home silences the rest.
  function ring(at: number, note: number, strength: number, pan: number) {
    if (!visitor.leaving && before < at && visitor.age >= at)
      audioManager.playDiscoveryNote(note, strength, 0, 'sine', pan);
  }
  function idle() {
    wind(0, 300);
    mother(0, 82);
    calf(0, 55);
  }
  return {
    idle,
    update({ aura }: Light, now: number) {
      const { kind, presence } = visitor;
      // When it has to go, no new call begins.
      if (!visitor.leaving) heard = visitor.age;
      const age = heard;
      if (!kind) {
        before = 0;
        return idle();
      }
      const pan = (aura.x - 0.5) * 1.3;
      const whole = kind === 'descent';
      const rush = whole ? bell((age - 3) / (arrives - 1)) + 0.8 * bell((age - leaves) / 8) : 0;
      wind((0.012 + 0.045 * rush) * bell(age / visitor.tempo[kind]) * presence, 260 + 220 * rush, pan);
      // The calf calls, she answers, and in between it is quiet.
      const call =
        kind === 'ripple'
          ? bell((age - 1) / 3) + bell((age - 5) / 3.4)
          : kind === 'gaze'
            ? 0.7 * bell((age - 16) / 3)
            : whole
              ? bell((age - slips - 1) / 3) + bell((age - slips - 6) / 3)
              : 0.4 * bell((age - 5) / 4);
      const hum = whole
        ? bell((age - looks) / 3) + bell((age - returns + 1.5) / 3.5)
        : kind === 'gaze'
          ? 0.7 * bell((age - 11) / 4)
          : 0;
      calf(0.085 * call * presence, pitch(chord[0] - 24 + 2 * call) * (1 + 0.012 * Math.sin(now * 7)), pan);
      mother(0.05 * hum * presence, pitch(chord[1] - 24 - 0.6 * (1 - hum)) * (1 + 0.004 * Math.sin(now * 4)), pan);
      if (kind === 'ripple') for (let i = 0; i < 3; i++) ring(2 + i * 2.4, chord[i], 0.09, pan);
      else if (kind === 'gaze') {
        ring(10, chord[0], 0.12, pan);
        ring(13, chord[2], 0.12, pan);
        ring(18, chord[1] + 12, 0.1, pan);
      } else if (whole) {
        ring(arrives, chord[0], 0.15, pan);
        ring(looks + 1, chord[1], 0.15, pan);
        // The calf plays, and every turn is a little higher.
        for (let i = 0; i < 9; i++)
          ring(slips + 2 + i * 1.1, chord[i % 3] + 12 * (1 + Math.floor(i / 5)), 0.08, 0.5 * Math.cos(i * 1.4));
        ring(leaves, chord[1], 0.12, pan);
        ring(leaves + 2, chord[0], 0.1, pan);
      } else for (let i = 0; i < 3; i++) ring(6 + i * 2, chord[i], 0.09, pan);
      before = age;
    },
  };
}
