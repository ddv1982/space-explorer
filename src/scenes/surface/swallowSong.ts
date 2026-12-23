import { audioManager } from '@/systems/AudioManager';
import { overhead, type Visitor } from '@/systems/exploration/visitor';
import type { Light } from './light';

type Voice = (hz: number, wave?: OscillatorType, rate?: number) => (level: number, pitch: number, pan?: number) => void;

// When it calls during the descent, and which notes. The last call comes from behind the pilot.
type Call = [at: number, notes: number[], strength: number];
const greeting: Call = [5, [2, 1], 0.18];
const calls: Call[] = [
  [7, [2, 1], 0.2],
  [13.5, [0, 2, 1], 0.34],
  [18.5, [2, 0, 1, 2], 0.46],
  [27.5, [1, 0], 0.2],
];

/** A low chord that swells as it comes closer, the air under its wings, and a call that is almost a bell. */
export function swallowSong(voice: Voice, chord: readonly number[], visitor: Visitor) {
  const root = voice(520, 'sine'),
    fifth = voice(900, 'triangle'),
    wings = voice(300, undefined, 0.5);
  const pitch = (note: number) => 440 * 2 ** (note / 12);
  let before = 0;
  // One note at a time, on the clock of the drive. A menu, a roof or the way home silences the rest.
  function sing([at, notes, strength]: Call, age: number, pan: number) {
    if (visitor.leaving) return;
    for (let i = 0; i < notes.length; i++) {
      const due = at + i * 0.55;
      if (before < due && age >= due) audioManager.playDiscoveryNote(chord[notes[i]] + 12, strength, 0, 'sine', pan);
    }
  }
  function idle() {
    root(0, 60);
    fifth(0, 60);
    wings(0, 200);
  }
  return {
    idle,
    update({ aura }: Light, now: number) {
      const { kind, age, presence } = visitor;
      if (!kind) {
        before = 0;
        return idle();
      }
      const pan = (aura.x - 0.5) * 1.4;
      const power = kind === 'descent' ? aura.power : 0.22 * presence * Math.min(1, age / 3);
      const breath = 1 + 0.12 * Math.sin(now * 0.9);
      root(0.05 * power * breath, pitch(chord[0] - 24) * (1 + 0.002 * Math.sin(now * 2.3)), pan * 0.4);
      fifth(0.014 * power * breath, pitch(chord[1] - 12) * (1 + 0.003 * Math.sin(now * 1.7)), pan);
      const passing = Math.exp(-(((age - overhead + 1.5) / 1.8) ** 2));
      wings(
        kind === 'descent'
          ? 0.09 * aura.power * (0.4 + 0.6 * Math.max(0, Math.sin(now * 1.2))) + 0.3 * passing * presence
          : 0,
        260 + 900 * passing,
        pan
      );
      if (kind === 'descent') for (const call of calls) sing(call, age, pan);
      else if (kind === 'greeting') sing(greeting, age, pan);
      before = age;
    },
  };
}
