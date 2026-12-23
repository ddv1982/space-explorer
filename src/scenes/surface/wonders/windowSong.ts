import { goes, hangs, looks, rises } from '@/config/wonders/nightMoth';
import { audioManager } from '@/systems/AudioManager';
import type { Visitor } from '@/systems/exploration/visitor';
import type { Light } from '../light';
import type { Voice } from './wonder';

const bell = (u: number) => Math.sin(Math.PI * Math.max(0, Math.min(1, u)));

/** Wings so large that you feel them more than you hear them, and a hundred small ones like glass. */
export function windowSong(voice: Voice, chord: readonly number[], visitor: Visitor) {
  const deep = voice(150, 'sine'),
    air = voice(420, undefined, 0.5),
    hum = voice(900, 'triangle');
  const pitch = (note: number) => 440 * 2 ** (note / 12);
  let before = 0;
  // One note at a time, on the clock of the drive, so that a menu or the way home silences the rest.
  function ring(at: number, note: number, strength: number, pan: number) {
    if (!visitor.leaving && before < at && visitor.age >= at)
      audioManager.playDiscoveryNote(note, strength, 0, 'sine', pan);
  }
  function idle() {
    deep(0, 60);
    air(0, 260);
    hum(0, 220);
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
      // The same beat as its wings.
      const stroke = whole ? Math.max(0, -Math.cos(age * 3.1)) ** 2 : 0;
      const close = whole ? bell((age - 5) / (goes + 2)) : 0;
      deep(
        (0.1 * close * (0.35 + 0.65 * stroke) + (kind === 'gaze' ? 0.05 * bell((age - 8) / 16) : 0)) * presence,
        pitch(chord[0] - 24) * (1 + 0.05 * stroke),
        pan * 0.4
      );
      air(0.055 * close * stroke * presence, 260 + 260 * stroke, pan);
      hum(
        0.022 *
          (whole ? bell((age - hangs) / (goes + 3 - hangs)) : kind === 'gaze' ? 0.6 * bell((age - 10) / 12) : 0) *
          presence,
        pitch(chord[1] - 12) * (1 + 0.003 * Math.sin(now * 1.7)),
        pan
      );
      if (kind === 'ripple')
        for (let i = 0; i < 3; i++) {
          // Down as the windows go out, up as they go on again.
          ring(1.2 + i * 1.3, chord[2 - i], 0.14, pan);
          ring(6.2 + i * 1.1, chord[i] + 12, 0.13, pan);
        }
      else if (kind === 'gaze') {
        ring(10, chord[0], 0.13, pan);
        ring(12.4, chord[2], 0.15, pan);
      } else if (whole) {
        ring(looks, chord[0], 0.2, pan);
        ring(looks + 0.7, chord[1] + 12, 0.18, pan);
        ring(looks + 1.4, chord[2] + 12, 0.18, pan);
        for (let i = 0; i < 9; i++)
          ring(rises + i * 0.8, chord[(i * 2) % 3] + 12 + 12 * (i % 2), 0.09, pan + 0.5 * Math.sin(i * 2.4));
        for (let i = 0; i < 3; i++) ring(goes + 2 + i * 1.3, chord[i] + 12, 0.12 - 0.03 * i, pan);
      } else for (let i = 0; i < 3; i++) ring(5 + i * 1.4, chord[i] + 12, 0.1, pan);
      before = age;
    },
  };
}
