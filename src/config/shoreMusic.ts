import type { ProceduralMusicLayerConfig } from './levels/music/types';
import type { Bar } from './levels/music/grid';
import type { Surface } from './surfaces';

// Eighth notes in semitones. The melody stays in the home key and the
// answering voice follows the chords overhead. Short bars end in silence.
export interface ShoreCue {
  tempo: number;
  voice: NonNullable<ProceduralMusicLayerConfig['timbre']>;
  register: 1 | 2;
  answer: NonNullable<ProceduralMusicLayerConfig['timbre']>;
  lead: Bar[];
  pulse: Bar[];
}

const r = null;
export const shoreMusic: Record<Surface['event'], ShoreCue> = {
  // The keeper whistles the opening five notes across the bay.
  shoal: {
    tempo: 64,
    voice: 'felt',
    register: 2,
    answer: 'harp',
    lead: [
      [-5, r, r, 2, r, 4],
      [r, -1, r, r, 0],
      [],
      [7, r, r, r, 4],
      [2, r, 4, r, r, 9],
      [7, r, r, r, 2],
      [r, r, -1, r, 2],
      [0],
    ],
    pulse: [[r, r, 7, r, 12, r, 16], [], [r, 0, r, 7, r, r, 14], []],
  },
  // A pair of distant calls separated by a breath in 7/8.
  leviathan: {
    tempo: 52,
    voice: 'glass',
    register: 2,
    answer: 'choir',
    lead: [[-5, r, r, 2], [], [9, r, r, r, r, 6], [2], [], [r, r, 11, r, 9], [6, r, r, 2], [-5]],
    pulse: [[0, r, 7], [], [r, r, r, 12], []],
  },
  embers: {
    tempo: 56,
    voice: 'cello',
    register: 1,
    answer: 'felt',
    lead: [[0], [-2, r, r, r, -5], [0, r, r, 2, 3], [], [7, r, r, r, 5], [3, r, 2], [-2, r, r, r, -5], [0]],
    pulse: [[0, r, r, 7, r, r, 0], [r, r, 0, r, 12], [0, r, r, r, r, 7], []],
  },
  clock: {
    tempo: 76,
    voice: 'felt',
    register: 2,
    answer: 'bell',
    lead: [
      [0, r, 1, r, r, 7],
      [5, r, r, 1],
      [0, r, r, r, -2],
      [],
      [r, 7, r, 8, r, 12],
      [10, r, r, 5],
      [1, r, 0, r, -2],
      [],
    ],
    pulse: [[0, r, 12, 7, r, 12, r, 7], [0, r, r, 7, 12, r, 7], [0, r, 12, 7, r, r, 12], [0]],
  },
  nursery: {
    tempo: 61,
    voice: 'flute',
    register: 2,
    answer: 'harp',
    lead: [
      [r, r, 2, r, 7],
      [8, r, r, 7, 5],
      [3, r, r, r, 0],
      [],
      [7, r, 10, r, r, 15],
      [12, r, r, 10],
      [8, r, r, 7, 3],
      [2],
    ],
    pulse: [[r, 7, r, 12, r, 15], [], [0, r, 7, r, r, 12, 14], [r, r, 7]],
  },
  beacon: {
    tempo: 49,
    voice: 'felt',
    register: 2,
    answer: 'cello',
    lead: [[-9, r, r, r, -2], [0], [], [r, r, r, 3, 2], [0, r, r, -2], [], [r, -5, r, r, -2], [0]],
    pulse: [[0], [], [r, r, 7], []],
  },
  choir: {
    tempo: 58,
    voice: 'glass',
    register: 2,
    answer: 'choir',
    lead: [[0, r, r, 7], [], [15, r, r, r, 12], [], [r, r, 8, r, 7], [3], [1, r, r, r, 7], [0]],
    pulse: [[], [r, 0, r, r, 7], [], [12, r, r, r, 7]],
  },
  windows: {
    tempo: 54,
    voice: 'choir',
    register: 1,
    answer: 'glass',
    lead: [[7], [10, r, r, 7], [5, r, r, r, 4], [], [0, r, r, r, 2], [4, r, 5, r, 10], [7], []],
    pulse: [[r, r, r, 7], [r, 12], [], [r, r, 14, r, r, 12]],
  },
  sails: {
    tempo: 72,
    voice: 'reed',
    register: 1,
    answer: 'harp',
    lead: [
      [-2, r, r, 1, r, 5],
      [7, r, r, 8],
      [5, r, r, 1, 0],
      [],
      [r, 3, r, 7, r, 12],
      [13, r, r, 8],
      [7, r, 5, r, 1],
      [0],
    ],
    pulse: [[0, r, r, 7, 12, r, 7], [0, r, 7, r, r, 12], [r, 0, r, 7, r, 12, 7], []],
  },
  gravity: {
    tempo: 51,
    voice: 'mist',
    register: 1,
    answer: 'glass',
    lead: [[12, r, r, 7], [3, r, r, 2], [0, r, r, r, -5], [], [-5, r, r, 0], [2, r, r, 3], [7, r, r, r, 12], []],
    pulse: [[], [14, r, 12], [7], [r, r, 0]],
  },
  garden: {
    tempo: 67,
    voice: 'harp',
    register: 2,
    answer: 'flute',
    lead: [
      [0, r, 3, 7, r, 10],
      [r, 12, r, r, 15],
      [17, r, r, 15, 12],
      [],
      [r, 7, r, 8, 12, r, 15],
      [10, r, r, r, 7],
      [3, r, 1, r, 0],
      [],
    ],
    pulse: [[r, r, r, r, 7], [0], [], [r, r, 12, r, 7]],
  },
  suns: {
    tempo: 60,
    voice: 'felt',
    register: 2,
    answer: 'glass',
    lead: [[0, r, 4, r, r, 11], [], [6, r, r, 7], [r, r, 4], [11, r, 7, r, r, 4], [], [2, r, r, 6], [0]],
    pulse: [[], [r, 11, r, 4, r, 0], [], [7, r, r, 12]],
  },
  migration: {
    tempo: 57,
    voice: 'choir',
    register: 2,
    answer: 'cello',
    lead: [[-5, r, r, 2], [3, r, r, 7], [10, r, 9, 7], [], [12, r, r, 10], [7, r, r, 5], [3, r, 2, 0], []],
    pulse: [[0, r, r, 7], [], [7, r, r, 12], [0]],
  },
  // The opening call returns an octave higher before settling at home.
  dawn: {
    tempo: 64,
    voice: 'signal',
    register: 2,
    answer: 'felt',
    lead: [
      [7, r, r, 14, r, 16],
      [r, 10, r, r, 12],
      [9, r, r, 7],
      [],
      [-5, r, r, 2, r, 4],
      [r, -2, r, r, 0],
      [2, r, r, 7, 4],
      [0],
    ],
    pulse: [[0, r, r, r, 7], [r, r, 12], [0, r, 7, r, r, 12], []],
  },
};
