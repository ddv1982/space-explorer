// The same light reaches the pilot in orbit and on the road. Times alternate
// between a lit interval and a rest, in milliseconds. An empty score holds.
export const signals = {
  shoal: { hue: 0x64ffbe, beat: [700, 500, 700, 500, 700, 2600] },
  beacon: { hue: 0xffbf65, beat: [900, 380, 300, 1900] },
  garden: { hue: 0x7fd0ff, beat: [] },
} as const;

export type Signal = (typeof signals)[keyof typeof signals];
