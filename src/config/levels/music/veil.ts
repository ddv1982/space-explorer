import { createScore } from './score.ts';

// Eighth-note rests leave the melody space between the guns.
const r = null;
export const crown = createScore({
  palette: 'crown',
  rootHz: 73.42,
  stage: {
    tempo: 96,
    mode: 'phrygian',
    chords: [1, 1, 2, 6, 4, 3, 2, 1],
    bass: [0, r, r, 0, r, 7, r, 12],
    pulse: [
      [0, r, 7, 12, r, 13, r, 7],
      [0, 7, r, 12, 15, r, 13, r],
    ],
    lead: [
      [0, r, r, 7, r, r, 8],
      [r, 7, r, 3],
      [1, r, r, 5, r, 3],
      [r, r, 0],
      [-5, r, r, 0, r, 3],
      [7, r, 8, r, r, 12],
      [13, r, r, 8, r, 7],
      [3, r, 1, r, 0],
    ],
  },
  boss: {
    tempo: 132,
    mode: 'phrygian-dominant',
    chords: [1, 2, 1, 6, 1, 4, 2, 1],
    bass: [0, 0, r, 7, 0, r, 12, r],
    pulse: [
      [0, 7, 12, r, 13, 12, 7, 4],
      [0, r, 7, 12, 16, 13, r, 7],
    ],
    lead: [
      [0, r, 1, 4, r, 7, r, 4],
      [1, r, 0, r, -2],
      [7, 8, r, 12, r, 8, 7],
      [4, r, 1, r, r, 0],
    ],
  },
});

export const mirror = createScore({
  palette: 'mirror',
  rootHz: 110,
  stage: {
    tempo: 106,
    mode: 'lydian',
    chords: [1, 2, 5, 3, 6, 2, 5, 1],
    bass: [0, r, 7, r, r, 12],
    pulse: [
      [0, r, 7, 11, r, 14, 7],
      [12, r, 7, 2, r, 7, 11],
    ],
    lead: [
      [4, r, 6, r, 11],
      [r, r, 9, 7, r, 6],
      [2, r, 4, r, 9],
      [r, 7, r, r, 4],
      [12, r, 11, r, 6],
      [r, r, 7, 9, r, 11],
      [9, r, 7, r, 2],
      [r, r, 4, r, 0],
    ],
  },
  boss: {
    tempo: 146,
    mode: 'dorian',
    chords: [1, 4, 7, 5, 3, 4, 2, 1],
    bass: [0, r, 7, 0, r, 12, r, 7],
    pulse: [
      [0, r, 3, 7, 12, r, 14, 15],
      [15, 14, r, 12, 7, 3, r, 0],
    ],
    lead: [
      [0, 3, r, 7, r, 9],
      [r, 14, 12, r, 9, r, 7],
      [2, 5, r, 9, r, 12],
      [r, 15, 14, r, 12, r, 9],
    ],
  },
});

export const migration = createScore({
  palette: 'migration',
  rootHz: 87.31,
  meter: { beatsPerBar: 6, beatUnit: 8 },
  stage: {
    tempo: 78,
    mode: 'dorian',
    chords: [1, 7, 4, 4, 6, 3, 7, 1],
    bass: [0, r, r, 7],
    pulse: [
      [0, r, 12, 14, r, 7],
      [0, 7, r, 15, r, 14],
    ],
    lead: [[0, r, r, r, 7], [9, r, 10], [r, 7, r, 5], [2], [3, r, r, r, 9], [12, r, 10], [r, 7, r, 2], [0]],
  },
  boss: {
    tempo: 114,
    mode: 'aeolian',
    chords: [1, 6, 4, 5, 1, 3, 7, 4],
    bass: [0, 7, r, 12, r, 7],
    pulse: [
      [0, 7, 12, 15, 14, 7],
      [0, 12, 15, 19, r, 14],
    ],
    lead: [
      [0, r, 7, 8],
      [10, r, 7, 5],
      [3, r, 2, 0],
      [r, -2, r, -5],
      [7, r, 8, 12],
      [15, r, 12, 10],
      [8, r, 7, 5],
      [3, r, 2, 0],
    ],
  },
});

export const light = createScore({
  palette: 'light',
  rootHz: 82.41,
  stage: {
    tempo: 112,
    mode: 'mixolydian',
    chords: [1, 5, 6, 4, 1, 7, 4, 1],
    bass: [0, r, r, 7, 12, r, 7],
    pulse: [
      [0, 7, r, 14, 16, 12, r, 7],
      [0, r, 7, 12, 14, r, 19, 16],
    ],
    lead: [
      [0, r, r, 7, r, 9],
      [r, 4, r, 5],
      [2, r, r, 9, r, 10],
      [7, r, 5, r, 4],
      [0, r, 7, r, 9, r, 12],
      [14, r, r, 10, r, 7],
      [9, r, 7, r, 5],
      [4, r, 2, r, 0],
    ],
  },
  boss: {
    tempo: 144,
    mode: 'ultralocrian',
    chords: [1, 2, 6, 4, 1, 7, 3, 2],
    bass: [0, 6, r, 0, 12, r, 6, 0],
    pulse: [
      [0, 6, 12, 13, r, 8, 6, 1],
      [0, 12, r, 6, 15, 13, 8, 6],
    ],
    lead: [
      [0, r, 6, r, 8, 12],
      [13, r, 8, r, 6],
      [1, r, 6, 8, r, 10],
      [6, r, 4, r, 3, 1],
      [0, r, 6, r, 8, 12, 15],
      [16, r, 13, r, 10],
      [8, 6, r, 4, 3, r, 1],
      [0, r, r, -6, r, 0],
    ],
  },
});
