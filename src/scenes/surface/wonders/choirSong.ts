import { answers, bows, leaves } from '@/config/wonders/crystalStag';
import { audioManager } from '@/systems/AudioManager';
import type { Visitor } from '@/systems/exploration/visitor';
import type { Light } from '../light';
import type { Voice } from './wonder';

const bell = (u: number) => Math.sin(Math.PI * Math.max(0, Math.min(1, u)));

/** Glass that sings, a chest like a cello, and one small voice that is almost in tune. */
export function choirSong(voice: Voice, chord: readonly number[], visitor: Visitor) {
  const chest = voice(260, 'triangle'),
    glass = voice(1800, 'sine'),
    child = voice(1500, 'sine');
  const pitch = (note: number) => 440 * 2 ** (note / 12);
  let before = 0;
  // One note at a time, on the clock of the drive, so that a menu or the way home silences the rest.
  function ring(at: number, note: number, strength: number, pan: number) {
    if (!visitor.leaving && before < at && visitor.age >= at)
      audioManager.playDiscoveryNote(note, strength, 0, 'sine', pan);
  }
  function idle() {
    chest(0, 80);
    glass(0, 440);
    child(0, 660);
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
      chest(
        0.06 * (whole ? bell((age - 5) / 32) : kind === 'gaze' ? 0.4 * bell((age - 9) / 16) : 0) * presence,
        pitch(chord[0] - 24) * (1 + 0.002 * Math.sin(now * 0.7)),
        pan * 0.5
      );
      const hum = whole ? bell((age - bows) / (leaves + 5 - bows)) : 0;
      glass(0.03 * hum * presence, pitch(chord[1]) * (1 + 0.0015 * Math.sin(now * 2.1)), pan);
      // The young one sings your three notes, the last of them a little flat, and then finds it.
      const sung = age - answers;
      const note = sung < 1.2 ? 0 : sung < 2.4 ? 1 : 2;
      const flat = note === 2 ? -0.55 * Math.max(0, 1 - Math.max(0, sung - 3) / 1.2) : 0;
      const call = whole ? Math.max(bell(sung / 1.15), bell((sung - 1.2) / 1.15), bell((sung - 2.4) / 3)) : 0;
      child(0.05 * call * presence, pitch(chord[note] + 12 + flat) * (1 + 0.006 * Math.sin(now * 32)), pan);
      if (kind === 'ripple')
        for (let i = 0; i < 3; i++) {
          ring(1.6 + i * 1.1, chord[i] + 12, 0.17, (i - 1) * 0.5);
          ring(6.2 + i * 1.1, chord[2 - i] + 12, 0.1, (1 - i) * 0.5);
        }
      else if (kind === 'gaze') {
        for (let i = 0; i < 3; i++) ring(2.5 + i * 2.2, chord[0] + 12, 0.08, pan);
        ring(12.4, chord[2] + 12, 0.18, pan);
      } else if (whole) {
        // The light climbs up its antlers, tine by tine.
        for (let i = 0; i < 6; i++) ring(bows + 0.3 + i * 0.5, chord[i % 3] + 12 * Math.floor(i / 3), 0.15, pan);
        for (let i = 0; i < 3; i++) ring(answers + 6 + i * 0.9, chord[i] + 12, 0.14, pan);
        for (let i = 0; i < 3; i++) ring(33 + i * 1.3, chord[2 - i] + 12, 0.12 - 0.03 * i, (i - 1) * 0.6);
      } else for (let i = 0; i < 3; i++) ring(6.5 + i * 1.3, chord[i] + 12, 0.1, pan);
      before = age;
    },
  };
}
