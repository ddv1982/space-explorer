import { burns, lands, leaves, looks } from '@/config/wonders/dawnOwl';
import { audioManager } from '@/systems/AudioManager';
import type { Visitor } from '@/systems/exploration/visitor';
import type { Light } from '../light';
import type { Voice } from './wonder';

const bell = (u: number) => Math.sin(Math.PI * Math.max(0, Math.min(1, u)));

/** An owl makes no sound when it flies by or comes to you. It calls twice, and then fourteen lamps ring one by one. */
export function owlSong(voice: Voice, chord: readonly number[], visitor: Visitor) {
  const air = voice(300, undefined, 0.5),
    call = voice(520, 'sine'),
    chest = voice(260, 'triangle');
  const pitch = (note: number) => 440 * 2 ** (note / 12);
  let before = 0,
    heard = 0;
  // One note at a time, on the clock of the drive, so that a menu or the way home silences the rest.
  function ring(at: number, note: number, strength: number, pan: number) {
    if (!visitor.leaving && before < at && visitor.age >= at)
      audioManager.playDiscoveryNote(note, strength, 0, 'sine', pan);
  }
  function idle() {
    air(0, 220);
    call(0, 220);
    chest(0, 110);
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
      // Only when it flies on over your head you hear the air it moves.
      const rush = whole ? bell((age - leaves - 1) / 5) : 0;
      const quiet = whole ? lands : 0;
      const breeze = kind === 'ripple' ? 0 : bell((age - quiet) / (visitor.tempo[kind] - quiet));
      air((0.008 * breeze + 0.02 * rush) * presence, 180 + 90 * rush, pan);
      // Hoo. Hoo-hoo.
      const from = whole ? looks + 1.2 : kind === 'gaze' ? 16.6 : kind === 'greeting' ? 7 : Infinity;
      const hoo = bell((age - from) / 0.9) + 0.8 * bell((age - from - 1.5) / 0.4) + bell((age - from - 2) / 1.1);
      const loud = whole ? 1 : kind === 'gaze' ? 0.7 : 0.35;
      call(0.05 * hoo * loud * presence, pitch(chord[0] - 12 - 0.7 * (1 - hoo)) * (1 + 0.003 * Math.sin(now * 6)), pan);
      chest(0.028 * hoo * loud * presence, pitch(chord[0] - 24), pan);
      if (kind === 'gaze') {
        ring(11.5, chord[1], 0.12, pan);
        ring(12.1, chord[2], 0.12, pan);
      } else if (whole) {
        ring(lands, chord[0], 0.14, pan);
        // One note for each lamp, and every row is higher than the last.
        for (let i = 0; i < 14; i++)
          ring(burns + ((i + 0.6) * 10.5) / 14, chord[i % 3] + 12 * Math.floor(i / 5), 0.085, pan * 0.7);
        for (let i = 0; i < 3; i++) ring(burns + 11.6 + i * 0.25, chord[i], 0.12, pan);
        ring(leaves + 3, chord[0], 0.1, pan);
      } else if (kind === 'greeting') for (let i = 0; i < 2; i++) ring(10.5 + i * 0.9, chord[2 - i], 0.09, pan);
      before = age;
    },
  };
}
