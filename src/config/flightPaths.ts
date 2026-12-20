import { signals, type Signal } from './recognition.ts';

/** A sector's three approaches share its destination, patrols and discovery timetable. */
type Track = 'horizon' | 'rings' | 'moons' | 'orbit' | 'eclipse' | 'deep';
type Landmark =
  'station' | 'yard' | 'wreck' | 'refinery' | 'telescope' | 'ice' | 'ore' | 'dust' | 'ash' | 'aurora' | 'lens' | 'sun';
export type Encounter =
  | 'ark'
  | 'convoy'
  | 'terminal'
  | 'wreckage'
  | 'glacier'
  | 'crust'
  | 'moonrise'
  | 'meteor'
  | 'eruption'
  | 'storm'
  | 'diamond'
  | 'tidal-star';
export interface FlightPath {
  name: string;
  track: Track;
  landmark: Landmark;
  light: number;
  /** Closest pass of the foreground, where reflected light peaks. */
  closest: number;
  /** The original solar path determines playable shadow cover until the last station clears. */
  cover?: readonly [start: number, peak: number, end: number, y: number, travel: number];
  encounters: readonly [Encounter, Encounter];
}
function path(
  name: string,
  track: Track,
  landmark: Landmark,
  light: number,
  closest: number,
  first: Encounter,
  second: Encounter,
  cover?: FlightPath['cover']
): FlightPath {
  return { name, track, landmark, light, closest, cover, encounters: [first, second] };
}
export interface WeatherProfile {
  field:
    'curtain' | 'cyclone' | 'rift' | 'bands' | 'dust' | 'shadow' | 'foundry' | 'vortex' | 'ice' | 'current' | 'solar';
  tint: number;
  speed: number;
  /** Apparent umbra radius, relative to the planet. */
  moon?: number;
  /** Spatial signature in the weather cell. The live site drives its timing. */
  signature?: [width: number, reach: number, contrast: number];
}

export type SkyObject = 'ark' | 'hauler' | 'ferry' | 'ice' | 'ore' | 'scaffold' | 'foundry' | 'dock' | 'dish';

interface SectorPaths {
  signal?: Signal;
  // Multipliers for the sunlit body in combat, then the quieter crossing tint.
  daylight: readonly [red: number, green: number, blue: number];
  crossing: number;
  traffic: readonly [lead: SkyObject, companion: SkyObject, light: number];
  world: string;
  weather: WeatherProfile;
  paths: readonly [FlightPath, FlightPath, FlightPath];
}
export const SECTOR_PATHS: readonly SectorPaths[] = [
  {
    world: 'aurora',
    signal: signals.shoal,
    daylight: [212, 234, 255],
    crossing: 0xbad8f7,
    traffic: ['ark', 'hauler', 0x69edff],
    weather: { field: 'curtain', moon: 0.107, tint: signals.shoal.hue, speed: 0.8 },
    paths: [
      path('Atmospheric sunrise', 'horizon', 'aurora', 0x69caff, 0.46, 'ark', 'diamond'),
      path('Orbital station', 'orbit', 'station', 0x89d7fe, 0.62, 'moonrise', 'convoy'),
      path('Moon flyby', 'moons', 'ice', 0xa2c8ff, 0.54, 'meteor', 'ark'),
    ],
  },
  {
    world: 'tideglass',
    daylight: [205, 234, 255],
    crossing: 0xb5d4eb,
    traffic: ['ferry', 'ore', 0xb7ecff],
    weather: { field: 'cyclone', moon: 0.082, tint: 0xdbffff, speed: 1, signature: [0.38, 0.84, 0.64] },
    paths: [
      path('Ocean horizon', 'horizon', 'sun', 0x74eaff, 0.57, 'glacier', 'diamond'),
      path('Ice drift', 'deep', 'ice', 0xb7eaff, 0.45, 'meteor', 'glacier'),
      path('Outer orbit', 'moons', 'telescope', 0x67c7eb, 0.65, 'glacier', 'moonrise'),
    ],
  },
  {
    world: 'ember',
    daylight: [242, 213, 190],
    crossing: 0xf3d6c6,
    traffic: ['foundry', 'ferry', 0xff9140],
    weather: { field: 'rift', moon: 0.119, tint: 0xff7039, speed: 1, signature: [0.16, 0.28, 0.8] },
    paths: [
      path('Volcanic nightside', 'eclipse', 'ash', 0xff5d2f, 0.58, 'eruption', 'diamond'),
      path('Ash clouds', 'orbit', 'dust', 0xff9675, 0.47, 'storm', 'eruption'),
      path('Molten horizon', 'horizon', 'ash', 0xff7936, 0.62, 'meteor', 'eruption'),
    ],
  },
  {
    world: 'clockwork',
    daylight: [240, 223, 207],
    crossing: 0xdec6aa,
    traffic: ['dock', 'hauler', 0xffdc89],
    weather: { field: 'bands', moon: 0.145, tint: 0xffd7b1, speed: 0.84, signature: [0.17, 0.52, 0.86] },
    paths: [
      path('Cloud tops', 'horizon', 'yard', 0xffd49a, 0.66, 'ark', 'storm'),
      path('Ring crossing', 'rings', 'ice', 0xffce8d, 0.53, 'glacier', 'convoy'),
      path('Outer moons', 'moons', 'yard', 0x87beff, 0.48, 'convoy', 'ark'),
    ],
  },
  {
    world: 'reef',
    daylight: [208, 238, 233],
    crossing: 0xb9d6d3,
    traffic: ['ore', 'hauler', 0x69ffc7],
    weather: { field: 'dust', moon: 0.065, tint: 0x96efdf, speed: 0.8, signature: [0.035, 0.48, 0.76] },
    paths: [
      path('Shattered moon', 'moons', 'ore', 0x6cf0d9, 0.48, 'crust', 'meteor'),
      path('Mineral belt', 'orbit', 'ore', 0xffbe86, 0.6, 'eruption', 'crust'),
      path('Deep passage', 'deep', 'dust', 0x78ded6, 0.55, 'crust', 'moonrise'),
    ],
  },
  {
    world: 'debris',
    signal: signals.beacon,
    daylight: [240, 227, 206],
    crossing: 0xe2d1bd,
    traffic: ['hauler', 'ferry', 0x94b2cf],
    weather: { field: 'dust', moon: 0.136, tint: 0xffd1ad, speed: 0.42 },
    paths: [
      path('Carrier graveyard', 'deep', 'wreck', 0xffbf93, 0.57, 'wreckage', 'convoy'),
      path('Debris field', 'orbit', 'wreck', 0xc3acff, 0.49, 'meteor', 'wreckage'),
      path('Lunar orbit', 'horizon', 'ore', 0xffe6c1, 0.61, 'wreckage', 'moonrise'),
    ],
  },
  {
    world: 'choir',
    daylight: [229, 214, 242],
    crossing: 0xcfbce7,
    traffic: ['dish', 'ice', 0xe8a9ff],
    weather: { field: 'curtain', moon: 0.093, tint: 0xbc87ff, speed: 1.25, signature: [0.14, 0.37, 0.66] },
    paths: [
      path('Polar aurora', 'horizon', 'aurora', 0x9ca1ff, 0.55, 'storm', 'convoy'),
      path('Violet rings', 'rings', 'ore', 0xcfabff, 0.46, 'moonrise', 'storm'),
      path('Distant moons', 'moons', 'aurora', 0x96caff, 0.65, 'storm', 'meteor'),
    ],
  },
  {
    world: 'eclipse',
    daylight: [223, 220, 242],
    crossing: 0xbabbe0,
    traffic: ['ark', 'ferry', 0x82a1ff],
    weather: { field: 'shadow', tint: 0x97beff, speed: 0.6, signature: [0.08, 0.51, 0.57] },
    paths: [
      path('Solar eclipse', 'eclipse', 'sun', 0xffd6a5, 0.48, 'moonrise', 'diamond', [0.91, 1.2, 1.04, 0.33, 0.32]),
      path('Dark orbit', 'deep', 'telescope', 0x878ddd, 0.58, 'diamond', 'convoy', [0.4, 0.54, 0.74, 0.21, 0.19]),
      path('Silver crescent', 'horizon', 'ice', 0xb2d0ff, 0.63, 'meteor', 'diamond', [1.34, 2.38, 1.98, 0.75, 0.44]),
    ],
  },
  {
    world: 'hive',
    daylight: [239, 219, 189],
    crossing: 0xe9ceaf,
    traffic: ['dock', 'hauler', 0xffb03d],
    weather: { field: 'foundry', moon: 0.103, tint: 0xff9144, speed: 1, signature: [0.065, 0.8, 0.78] },
    paths: [
      path('Industrial orbit', 'orbit', 'refinery', 0xffac56, 0.51, 'terminal', 'convoy'),
      path('Foundry rings', 'rings', 'refinery', 0xff9745, 0.63, 'ark', 'terminal'),
      path('Asteroid clusters', 'moons', 'wreck', 0xffbb75, 0.45, 'crust', 'terminal'),
    ],
  },
  {
    world: 'eventide',
    daylight: [223, 212, 242],
    crossing: 0xc3b4e7,
    traffic: ['ferry', 'ferry', 0x9caaff],
    weather: { field: 'vortex', tint: 0xff9659, speed: 1.4, signature: [0.24, 0.86, 0.54] },
    paths: [
      path('Gravitational lens', 'deep', 'lens', 0x887aff, 0.64, 'moonrise', 'tidal-star'),
      path('Collapsing star', 'eclipse', 'lens', 0xff9676, 0.49, 'tidal-star', 'diamond'),
      path('Final approach', 'horizon', 'lens', 0xbca0ff, 0.54, 'tidal-star', 'meteor'),
    ],
  },
  {
    world: 'crown',
    signal: signals.garden,
    daylight: [240, 225, 206],
    crossing: 0xdfc9af,
    traffic: ['dock', 'scaffold', 0xffbc8e],
    weather: { field: 'rift', moon: 0.158, tint: 0xffb25d, speed: 0.62 },
    paths: [
      path('Fracture line', 'horizon', 'wreck', 0xffb665, 0.54, 'wreckage', 'crust'),
      path('Fallen capitals', 'orbit', 'yard', 0xffda92, 0.42, 'terminal', 'wreckage'),
      path('Cinder belt', 'rings', 'ore', 0xff8050, 0.61, 'eruption', 'wreckage'),
    ],
  },
  {
    world: 'mirror',
    daylight: [212, 229, 242],
    crossing: 0xbdcfe1,
    traffic: ['dish', 'ore', 0x7ceeff],
    weather: { field: 'ice', moon: 0.075, tint: 0xacf1ff, speed: 0.7, signature: [0.043, 0.31, 0.74] },
    paths: [
      path('Twin sunrise', 'horizon', 'ice', 0x66eeff, 0.51, 'glacier', 'storm'),
      path('Frozen reflections', 'moons', 'telescope', 0xabafff, 0.62, 'glacier', 'terminal'),
      path('Silver tide', 'eclipse', 'sun', 0xeab6ff, 0.46, 'glacier', 'ark'),
    ],
  },
  {
    world: 'migration',
    daylight: [198, 242, 234],
    crossing: 0xacdcca,
    traffic: ['hauler', 'ark', 0x73ffe1],
    weather: { field: 'current', moon: 0.128, tint: 0x5bffcb, speed: 0.72, signature: [0.23, 0.44, 0.87] },
    paths: [
      path('Nursery clouds', 'rings', 'aurora', 0x5bffd5, 0.44, 'storm', 'crust'),
      path('Night current', 'deep', 'dust', 0xa383ff, 0.57, 'ark', 'moonrise'),
      path('Cloud song', 'horizon', 'aurora', 0x73caff, 0.64, 'diamond', 'storm'),
    ],
  },
  {
    world: 'light',
    daylight: [217, 211, 186],
    crossing: 0xc2b599,
    traffic: ['hauler', 'dock', 0xffd186],
    weather: { field: 'solar', tint: 0xffb755, speed: 1.14, signature: [0.049, 0.175, 0.42] },
    paths: [
      path('Sun forge', 'eclipse', 'yard', 0xffca71, 0.55, 'eruption', 'terminal'),
      path('The scaffolds', 'orbit', 'station', 0xffe6ae, 0.48, 'terminal', 'diamond'),
      path('Heart of dawn', 'horizon', 'sun', 0xff9868, 0.68, 'eruption', 'convoy'),
    ],
  },
];
