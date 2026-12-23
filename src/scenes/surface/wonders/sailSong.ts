import { glides, leaves, looks, shares } from '@/config/wonders/sailDragon';
import { audioManager } from '@/systems/AudioManager';
import type { Visitor } from '@/systems/exploration/visitor';
import type { Light } from '../light';
import type { Voice } from './wonder';

const bell = (u: number) => Math.sin(Math.PI * Math.max(0, Math.min(1, u)));

/** Canvas in the wind, a low throat, and brass that has lain in the sun. */
export function sailSong(voice: Voice, chord: readonly number[], visitor: Visitor) {
  const throat = voice(190, 'triangle'),
    canvas = voice(520, undefined, 0.6),
    brass = voice(1300, 'triangle');
  const pitch = (note: number) => 440 * 2 ** (note / 12);
  let before = 0;
  // One note at a time, on the clock of the drive, so that a menu or the way home silences the rest.
  function ring(at: number, note: number, strength: number, pan: number) {
    if (!visitor.leaving && before < at && visitor.age >= at)
      audioManager.playDiscoveryNote(note, strength, 0, 'sine', pan);
  }
  function idle() {
    throat(0, 70);
    canvas(0, 300);
    brass(0, 330);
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
      const here = whole ? bell((age - 4) / (leaves + 3)) : 0,
        calm = whole ? bell((age - glides) / (leaves - glides)) : 0;
      // The same beat as its wings: the air is loudest on the way down.
      const stroke = Math.max(0, -Math.cos(age * 2.1)) ** 2 * (1 - 0.8 * calm);
      const purr = whole ? bell((age - looks) / 6) : kind === 'gaze' ? 0.6 * bell((age - 10) / 12) : 0;
      throat(
        (0.09 * purr * (0.75 + 0.25 * Math.sin(now * 17)) + 0.04 * here) * presence,
        pitch(chord[0] - 24) * (1 + 0.02 * Math.sin(now * 0.8)),
        pan * 0.5
      );
      canvas(
        (0.06 * here * (0.25 + 0.75 * stroke) + (kind === 'gaze' ? 0.012 * purr : 0)) * presence,
        300 + 340 * stroke,
        pan
      );
      brass(
        0.022 * (whole ? bell((age - shares) / (leaves - shares)) : 0) * presence,
        pitch(chord[1]) * (1 + 0.002 * Math.sin(now * 2.1)),
        pan
      );
      if (kind === 'ripple')
        for (let i = 0; i < 6; i++) ring(1 + i * 1.3, chord[i % 3] + 12 * (i > 2 ? 1 : 0), 0.14, pan);
      else if (kind === 'gaze') {
        ring(9.5, chord[0] - 12, 0.15, pan);
        ring(12, chord[2], 0.15, pan);
      } else if (whole) {
        ring(looks, chord[0], 0.19, pan);
        ring(looks + 1.2, chord[1], 0.17, pan);
        for (let i = 0; i < 6; i++)
          ring(shares + 0.6 + i * 0.9, chord[i % 3] + 12 * (1 + (i > 2 ? 1 : 0)), 0.13, pan * 0.6);
        for (let i = 0; i < 3; i++) ring(leaves + 2 + i * 1.5, chord[2 - i] + 12, 0.12 - 0.03 * i, pan);
      } else for (let i = 0; i < 3; i++) ring(5 + i * 1.6, chord[i], 0.1, pan);
      before = age;
    },
  };
}
