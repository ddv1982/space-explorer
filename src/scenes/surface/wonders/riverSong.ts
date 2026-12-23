import { looked, returns, rises } from '@/config/wonders/riverSerpent';
import { audioManager } from '@/systems/AudioManager';
import type { Visitor } from '@/systems/exploration/visitor';
import type { Light } from '../light';
import type { Voice } from './wonder';

const bell = (u: number) => Math.sin(Math.PI * Math.max(0, Math.min(1, u)));

/** A heart in the ground, a furnace that breathes in when it comes close, and glass that rings as it bends. */
export function riverSong(voice: Voice, chord: readonly number[], visitor: Visitor) {
  const heart = voice(180, 'sine'),
    hum = voice(620, 'triangle'),
    breath = voice(420, undefined, 0.45);
  const pitch = (note: number) => 440 * 2 ** (note / 12);
  let before = 0;
  // One note at a time, on the clock of the drive, so that a menu or the way home silences the rest.
  function ring(at: number, note: number, strength: number, pan: number) {
    if (!visitor.leaving && before < at && visitor.age >= at)
      audioManager.playDiscoveryNote(chord[note] + 12, strength, 0, 'sine', pan);
  }
  function idle() {
    heart(0, 50);
    hum(0, 200);
    breath(0, 200);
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
      const phase = (age * 1.15) % 1,
        late = (age * 1.15 + 0.72) % 1;
      const beat = Math.exp(-6 * phase) + 0.6 * Math.exp(-8 * late);
      const calm =
        kind === 'gaze' ? bell(age / 28) ** 0.5 : kind === 'ripple' ? 0.6 * bell(age / 11) : bell(age / rises);
      heart(0.13 * beat * calm * presence, pitch(chord[0] - 24), 0);
      const whole = kind === 'descent';
      hum(
        (whole ? 0.03 * aura.power : 0.006) * presence * (1 + 0.15 * Math.sin(now * 1.1)),
        pitch(chord[1] - 12) * (1 + 0.004 * Math.sin(now * 1.9)),
        pan * 0.6
      );
      // It breathes out once beside you, and the fire roars softly on its way back.
      const near = whole ? bell((age - looked + 3.2) / 3.4) : 0,
        home = whole ? bell((age - returns) / 5) : 0;
      breath((0.17 * near ** 2 + 0.1 * home + 0.03 * aura.power) * presence, 240 + 620 * near + 200 * home, pan);
      if (whole) {
        ring(9, 1, 0.24, 0.5);
        ring(12.5, 2, 0.28, 0.1);
        ring(15.4, 0, 0.32, -0.5);
        ring(18.6, 1, 0.38, -0.2);
        ring(19.2, 2, 0.38, -0.1);
        ring(27, 0, 0.22, 0.4);
      } else if (kind === 'greeting') {
        ring(4, 1, 0.18, 0.4);
        ring(4.6, 2, 0.18, 0.3);
      }
      before = age;
    },
  };
}
