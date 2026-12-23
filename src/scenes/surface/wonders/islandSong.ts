import { arrives, leaves, looks, shares } from '@/config/wonders/islandTurtle';
import { audioManager } from '@/systems/AudioManager';
import type { Visitor } from '@/systems/exploration/visitor';
import type { Light } from '../light';
import type { Voice } from './wonder';

const bell = (u: number) => Math.sin(Math.PI * Math.max(0, Math.min(1, u)));

/** Stone that hums, a breath as long as a tide, and glass that wakes up. */
export function islandSong(voice: Voice, chord: readonly number[], visitor: Visitor) {
  const stone = voice(150, 'triangle'),
    breath = voice(380, undefined, 0.5),
    glass = voice(1500, 'sine');
  const pitch = (note: number) => 440 * 2 ** (note / 12);
  let before = 0;
  // One note at a time, on the clock of the drive, so that a menu or the way home silences the rest.
  function ring(at: number, note: number, strength: number, pan: number) {
    if (!visitor.leaving && before < at && visitor.age >= at)
      audioManager.playDiscoveryNote(note, strength, 0, 'sine', pan);
  }
  function idle() {
    stone(0, 60);
    breath(0, 240);
    glass(0, 440);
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
      const here = whole ? bell((age - 3) / (leaves + 4)) : kind === 'gaze' ? 0.5 * bell((age - 7) / 21) : 0;
      // The same slow stroke as its flippers.
      const stroke = Math.max(0, -Math.cos(age * 1.15)) ** 2;
      const call = whole ? bell((age - looks) / 5) : kind === 'gaze' ? 0.6 * bell((age - 14) / 6) : 0;
      stone(
        (0.07 * here + 0.09 * call) * presence,
        pitch(chord[0] - 24) * (1 + 0.12 * call + 0.012 * Math.sin(now * 0.5)),
        pan * 0.5
      );
      breath(0.05 * here * (0.2 + 0.8 * stroke) * presence, 210 + 230 * stroke, pan);
      glass(
        0.02 * (whole ? bell((age - shares) / (leaves + 2 - shares)) : 0) * presence,
        pitch(chord[1] + 12) * (1 + 0.003 * Math.sin(now * 1.7)),
        pan
      );
      if (kind === 'ripple')
        for (let i = 0; i < 5; i++) ring(1 + i * 1.6, chord[i % 3] + 12 * (i > 2 ? 1 : 0), 0.13, pan);
      else if (kind === 'gaze') {
        ring(9, chord[0], 0.13, pan);
        ring(14.5, chord[1], 0.15, pan);
        ring(16.5, chord[2], 0.13, pan);
      } else if (whole) {
        ring(arrives, chord[0], 0.15, pan);
        ring(looks + 0.5, chord[1], 0.18, pan);
        // One note for every stone that lets go.
        for (let i = 0; i < 9; i++)
          ring(shares + 0.5 + i * 0.5, chord[i % 3] + 12 * (1 + Math.floor(i / 5)), 0.11, pan * 0.6);
        for (let i = 0; i < 3; i++) ring(leaves + 2 + i * 1.7, chord[2 - i] + 12, 0.12 - 0.03 * i, pan);
      } else for (let i = 0; i < 3; i++) ring(6 + i * 2, chord[i], 0.1, pan);
      before = age;
    },
  };
}
