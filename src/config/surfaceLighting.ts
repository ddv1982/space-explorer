import type { Surface } from './surfaces';

type Spectrum = [fill: number, rim: number, sunset: number, storm: number];
export const spectra: Record<Surface['event'], Spectrum> = {
  shoal: [0x277f94, 0x40ffbd, 0xffaa52, 0x092e42],
  leviathan: [0x2755b9, 0x95edff, 0xffabac, 0x102957],
  embers: [0x613451, 0xff4326, 0xffb52b, 0x2d1423],
  clock: [0x206b77, 0x4fe8cf, 0xffb64f, 0x103538],
  nursery: [0x415c99, 0xff7981, 0xff975e, 0x272242],
  beacon: [0x3455ac, 0xe7b369, 0xff983d, 0x272c49],
  choir: [0x7244ac, 0xe5a3ff, 0xff81b1, 0x281743],
  windows: [0x503798, 0xa680ff, 0xff9254, 0x1e1239],
  sails: [0x456482, 0xffb632, 0xff7629, 0x1a283b],
  gravity: [0x63308b, 0xff49cb, 0xff639b, 0x340f3e],
  garden: [0x327b68, 0xbded64, 0xffbf4b, 0x123732],
  suns: [0x795ca9, 0xff9ed5, 0xff8093, 0x32224c],
  migration: [0x297e80, 0x66efb2, 0xffc991, 0x103b42],
  dawn: [0x64508a, 0xffd351, 0xff912e, 0x35203d],
};

// The air just above the road in each painting, by day and by night. Haze and
// shade on the 3D ground take this colour, so the ground stands in the same air. Light
// multiplies the rock, so moonlight is set apart: bluer on orange rock, paler on violet.
export const air: Record<Surface['event'], [day: number, night: number, moon: number]> = {
  shoal: [0x8fb8b2, 0x193c54, 0x1d3c56],
  leviathan: [0x6f8fb0, 0x24365e, 0x24365e],
  embers: [0x572426, 0x301920, 0x3a2024],
  clock: [0x664b3b, 0x1b2c36, 0x3c5496],
  nursery: [0x6d7f9c, 0x27305a, 0x27305a],
  beacon: [0x7a5441, 0x1a2544, 0x4454c8],
  choir: [0x9875b9, 0x4b3f7a, 0x8a84ae],
  windows: [0x523f91, 0x524499, 0xab8bd2],
  sails: [0x7a5135, 0x353944, 0x545eb4],
  gravity: [0xa36fca, 0x5d4492, 0xb096c8],
  garden: [0x77947f, 0x1f4149, 0x2c4474],
  suns: [0xa582b4, 0x463a6e, 0x463a6e],
  migration: [0x9ca29a, 0x285564, 0x33586a],
  dawn: [0xc08a60, 0x43405f, 0x6266c8],
};

/** What the low sun leaves in the shade of the land, on a road that faces the sunset. */
export const lowSun: Partial<Record<Surface['event'], number>> = { shoal: 0xdbb0a8 };

/** The colour that a living wonder casts over the land. */
export const wonderLight: Partial<Record<Surface['event'], number>> = {
  shoal: 0x5cffcb,
  leviathan: 0x5cffcb,
  embers: 0xb07a50,
  clock: 0xd09a55,
  nursery: 0xff9d92,
  beacon: 0xffc277,
  choir: 0xc79bff,
  windows: 0xc9a2ff,
  sails: 0xffb648,
  gravity: 0xb48cff,
  garden: 0xffc45e,
  suns: 0xffb4a8,
  migration: 0x9dffe0,
  dawn: 0xffc873,
};

// Highest important feature in top-origin painting coordinates. Leave
// centred compositions alone. Ease the framing across each regional seam.
export const headroom: Partial<Record<Surface['event'], number[]>> = {
  shoal: [1, 1, 0.022],
  clock: [0.012, 1, 1],
  choir: [1, 0.016, 1],
  windows: [1, 1, 0.08],
  sails: [0.018, 0.075, 0.08],
  garden: [1, 1, 0.075],
  suns: [0.02, 1, 0.08],
  migration: [0.015, 1, 1],
  dawn: [1, 0.012, 1],
};
