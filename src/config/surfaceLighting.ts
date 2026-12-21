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
