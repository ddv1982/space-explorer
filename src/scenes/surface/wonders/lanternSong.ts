import { BEAT, dives, held, turns } from '@/config/wonders/lanternMedusa';
import { audioManager } from '@/systems/AudioManager';
import type { Visitor } from '@/systems/exploration/visitor';
import type { Light } from '../light';
import type { Voice } from './wonder';

const bell = (u: number) => Math.sin(Math.PI * Math.max(0, Math.min(1, u)));

/** A slow breath under the water, a lullaby of glass, and small voices when the young come out. */
export function lanternSong(voice: Voice, chord: readonly number[], visitor: Visitor) {
  const deep = voice(240, 'sine'),
    hum = voice(900, 'triangle'),
    water = voice(520, undefined, 0.4);
  const pitch = (note: number) => 440 * 2 ** (note / 12);
  let before = 0;
  // One note at a time, on the clock of the drive, so that a menu or the way home silences the rest.
  function ring(at: number, note: number, strength: number, pan: number) {
    if (!visitor.leaving && before < at && visitor.age >= at)
      audioManager.playDiscoveryNote(note, strength, 0, 'sine', pan);
  }
  function idle() {
    deep(0, 50);
    hum(0, 200);
    water(0, 200);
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
      const breath = bell(((age / BEAT) % 1) * 1.1);
      deep(0.09 * aura.power * (0.5 + 0.5 * breath) * presence, pitch(chord[0] - 24), 0);
      hum(
        (whole ? 0.03 : 0.012) * aura.power * presence * (0.7 + 0.3 * Math.sin(now * 0.9)),
        pitch(chord[1] - 12) * (1 + 0.003 * Math.sin(now * 2.1)),
        pan * 0.6
      );
      // The water moves when she turns.
      const out = whole ? bell((age - turns) / 5) : 0;
      water((0.14 * out ** 2 + 0.02 * aura.power * breath) * presence, 300 + 500 * out, pan);
      if (kind === 'ripple') for (let i = 0; i < 5; i++) ring(1 + i * 1.9, chord[i % 3] + 12, 0.16, -0.5 + i * 0.25);
      else if (kind === 'gaze') for (let i = 0; i < 6; i++) ring(3 + i * BEAT, chord[i % 2] + 12, 0.12, pan);
      else if (whole) {
        for (let i = 0; i < 4; i++) ring(turns + 2 + i * 1.7, chord[i % 3], 0.3, pan * 0.5);
        for (let i = 0; i < 6; i++) ring(held - 2.6 + i * 0.55, chord[(i * 2) % 3] + 24, 0.13, -0.4 + i * 0.16);
        for (let i = 0; i < 3; i++) ring(dives + 1 + i * 2.2, chord[2 - i] + 12, 0.22 - 0.04 * i, pan);
      } else for (let i = 0; i < 3; i++) ring(3 + i * BEAT, chord[i] + 12, 0.12, pan);
      before = age;
    },
  };
}
