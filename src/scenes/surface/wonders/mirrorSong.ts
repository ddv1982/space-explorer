import { leaves, looks, rises, shares, waves } from '@/config/wonders/mirrorNautilus';
import { audioManager } from '@/systems/AudioManager';
import type { Visitor } from '@/systems/exploration/visitor';
import type { Light } from '../light';
import type { Voice } from './wonder';

const bell = (u: number) => Math.sin(Math.PI * Math.max(0, Math.min(1, u)));

/** Water that breathes, a horn from far below, and one glass note for every chamber. */
export function mirrorSong(voice: Voice, chord: readonly number[], visitor: Visitor) {
  const water = voice(620, undefined, 0.7),
    horn = voice(420, 'triangle'),
    twin = voice(900, 'sine');
  const pitch = (note: number) => 440 * 2 ** (note / 12);
  let before = 0,
    heard = 0;
  // One note at a time, on the clock of the drive, so that a menu or the way home silences the rest.
  function ring(at: number, note: number, strength: number, pan: number) {
    if (!visitor.leaving && before < at && visitor.age >= at)
      audioManager.playDiscoveryNote(note, strength, 0, 'sine', pan);
  }
  function idle() {
    water(0, 400);
    horn(0, 110);
    twin(0, 440);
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
      const surge = whole ? bell((age - rises) / 5) + 0.7 * bell((age - leaves) / 5) : 0;
      water((0.012 + 0.05 * surge) * bell(age / visitor.tempo[kind]) * presence, 330 + 260 * surge, pan);
      // The sea calls first. The one that floats on it answers.
      const first = whole ? bell((age - waves) / 2.4) : kind === 'gaze' ? 0.7 * bell((age - 8) / 2.4) : 0,
        then = whole ? bell((age - waves - 2) / 2.8) : kind === 'gaze' ? 0.7 * bell((age - 16) / 2.8) : 0;
      twin(0.022 * first * presence, pitch(chord[2] - 0.3 * (1 - first)) * (1 + 0.004 * Math.sin(now * 5)), -pan);
      horn(0.05 * then * presence, pitch(chord[0] - 12 - 0.5 * (1 - then)) * (1 + 0.003 * Math.sin(now * 4)), pan);
      if (kind === 'ripple') for (let i = 0; i < 4; i++) ring(1 + i * 2, chord[i % 3], 0.13, pan);
      else if (kind === 'gaze') {
        ring(3, chord[1], 0.12, pan);
        ring(13.5, chord[0], 0.14, pan);
        ring(18, chord[2], 0.13, pan);
      } else if (whole) {
        ring(rises + 1, chord[0], 0.16, pan);
        ring(looks + 0.5, chord[1], 0.16, pan);
        // Up through its chambers, from the smallest to the largest.
        for (let i = 0; i < 12; i++)
          ring(shares + i * 0.55, chord[i % 3] + 12 * (2 - Math.floor(i / 4)), 0.07 + 0.005 * i, pan * 0.6);
        for (let i = 0; i < 3; i++) ring(leaves + 2.5 + i * 1.6, chord[2 - i], 0.12 - 0.03 * i, pan);
      } else for (let i = 0; i < 3; i++) ring(6 + i * 2, chord[i], 0.1, pan);
      before = age;
    },
  };
}
