import { glides, leaves, looks, shares } from '@/config/wonders/leafBird';
import { audioManager } from '@/systems/AudioManager';
import type { Visitor } from '@/systems/exploration/visitor';
import type { Light } from '../light';
import type { Voice } from './wonder';

const bell = (u: number) => Math.sin(Math.PI * Math.max(0, Math.min(1, u)));

/** Dry leaves in the wind, wings, and a flute that asks and gets an answer. */
export function gardenSong(voice: Voice, chord: readonly number[], visitor: Visitor) {
  const rustle = voice(2600, undefined, 0.9),
    wings = voice(480, undefined, 0.6),
    flute = voice(1500, 'triangle');
  const pitch = (note: number) => 440 * 2 ** (note / 12);
  let before = 0;
  // One note at a time, on the clock of the drive, so that a menu or the way home silences the rest.
  function ring(at: number, note: number, strength: number, pan: number) {
    if (!visitor.leaving && before < at && visitor.age >= at)
      audioManager.playDiscoveryNote(note, strength, 0, 'sine', pan);
  }
  function idle() {
    rustle(0, 1500);
    wings(0, 300);
    flute(0, 440);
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
        calm = whole ? bell((age - glides) / (leaves - glides)) : 0,
        give = whole ? bell((age - shares) / (leaves + 2 - shares)) : 0;
      // The same beat as its wings: the air is loudest on the way down.
      const stroke = Math.max(0, -Math.cos(age * 3.1)) ** 2 * (1 - 0.8 * calm);
      const shake = kind === 'gaze' ? bell((age - 10.5) / 4) + 0.5 * bell((age - 21.5) / 4) : 0;
      const wind = kind === 'ripple' ? bell(age / 11) : 0;
      rustle(
        (0.022 * wind + 0.03 * shake * (0.6 + 0.4 * Math.sin(now * 23)) + 0.02 * give) * presence,
        1300 + 700 * (wind + give) + 260 * Math.sin(now * 1.3),
        pan
      );
      wings(0.055 * here * (0.2 + 0.8 * stroke) * presence, 280 + 320 * stroke, pan);
      // Two long calls: it bends up to the note, as a bird does.
      const call = whole
        ? Math.max(bell((age - looks) / 1.6), bell((age - looks - 2.1) / 2.2))
        : kind === 'gaze'
          ? 0.6 * bell((age - 15) / 1.8)
          : 0;
      flute(
        0.03 * call * presence,
        pitch(chord[age > looks + 2 ? 2 : 1] - 0.8 * (1 - call)) * (1 + 0.006 * Math.sin(now * 31)),
        pan
      );
      if (kind === 'ripple') for (let i = 0; i < 6; i++) ring(1 + i * 1.3, chord[i % 3] + (i > 2 ? 12 : 0), 0.12, pan);
      else if (kind === 'gaze') {
        ring(9.5, chord[0], 0.13, pan);
        ring(12, chord[1], 0.13, pan);
        ring(13.2, chord[2], 0.13, pan);
      } else if (whole) {
        // The leaves come down one by one.
        for (let i = 0; i < 9; i++)
          ring(shares + 0.5 + i * 0.8, chord[(9 - i) % 3] + (i < 5 ? 12 : 0), 0.12, pan * 0.6);
        for (let i = 0; i < 3; i++) ring(leaves + 2 + i * 1.5, chord[2 - i], 0.12 - 0.03 * i, pan);
      } else for (let i = 0; i < 3; i++) ring(5 + i * 1.6, chord[i], 0.1, pan);
      before = age;
    },
  };
}
