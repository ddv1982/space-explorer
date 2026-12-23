import { audioManager } from '@/systems/AudioManager';
import type { Visitor } from '@/systems/exploration/visitor';
import type { Light } from '../light';
import { knocks, leaves, opens, stands } from '@/config/wonders/cityBelow';
import type { Voice } from './wonder';

/** A chord far below hearing that rises with it, a double knock on the ice, and one long call. */
export function citySong(voice: Voice, chord: readonly number[], visitor: Visitor) {
  const root = voice(260, 'sine'),
    call = voice(700, 'triangle'),
    sea = voice(300, undefined, 0.4);
  const pitch = (note: number) => 440 * 2 ** (note / 12);
  let before = 0;
  // One knock at a time, on the clock of the drive, so that a menu or the way home silences the rest.
  function knock(at: number, age: number, strength: number) {
    if (!visitor.leaving && before < at && age >= at)
      audioManager.playDiscoveryNote(chord[0] - 12, strength, 0, 'sine', 0);
  }
  function idle() {
    root(0, 50);
    call(0, 200);
    sea(0, 200);
  }
  return {
    idle,
    update({ aura }: Light, now: number) {
      const { kind, age, presence } = visitor;
      if (!kind) {
        before = 0;
        return idle();
      }
      const whole = kind === 'descent';
      const breath = 1 + 0.15 * Math.sin(now * 0.8);
      root((whole ? 0.075 * aura.power : 0.022 * Math.min(1, age / 3)) * presence * breath, pitch(chord[0] - 24), 0);
      // It calls when the eye opens, and once more from far away.
      const near = whole ? Math.sin(Math.PI * Math.max(0, Math.min(1, (age - opens - 0.6) / 4))) : 0;
      const from = kind === 'greeting' ? 6 : stands + 1;
      const far = whole || kind === 'greeting' ? Math.sin(Math.PI * Math.max(0, Math.min(1, (age - from) / 5))) : 0;
      const slide = near ? (age - opens) / 4 : (age - from) / 5;
      call(
        (0.05 * near + 0.028 * far) * presence,
        pitch(chord[1] - 24) * (1 + 0.5 * Math.sin(Math.PI * Math.max(0, Math.min(1, slide))) ** 2),
        far * 0.4
      );
      // Water closes behind it, then runs off the tail.
      const wash = whole ? Math.exp(-(((age - leaves - 5) / 2.6) ** 2)) + 0.7 * far : 0.5 * far;
      sea(0.16 * wash * presence, 260 + 700 * far, far * 0.4);
      if (whole) for (const at of knocks) knock(at, age, 0.42);
      else if (kind === 'gaze')
        for (let at = 6; at < 24; at += 7) for (const late of [0, 0.7]) knock(at + late, age, 0.3);
      else if (kind === 'greeting') for (const at of [2.5, 3.2]) knock(at, age, 0.3);
      before = age;
    },
  };
}
