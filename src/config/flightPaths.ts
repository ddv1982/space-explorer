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
  /** Time of closest approach, then the two overlapping background encounters. */
  closest: number;
  encounters: readonly [Encounter, Encounter];
}
function path(
  name: string,
  track: Track,
  landmark: Landmark,
  light: number,
  closest: number,
  first: Encounter,
  second: Encounter
): FlightPath {
  return { name, track, landmark, light, closest, encounters: [first, second] };
}
interface SectorPaths {
  world: string;
  paths: readonly [FlightPath, FlightPath, FlightPath];
}
export const SECTOR_PATHS: readonly SectorPaths[] = [
  {
    world: 'aurora',
    paths: [
      path('Atmospheric sunrise', 'horizon', 'aurora', 0x69caff, 0.46, 'ark', 'diamond'),
      path('Orbital station', 'orbit', 'station', 0x89d7fe, 0.62, 'moonrise', 'convoy'),
      path('Moon flyby', 'moons', 'ice', 0xa2c8ff, 0.54, 'meteor', 'ark'),
    ],
  },
  {
    world: 'tideglass',
    paths: [
      path('Ocean horizon', 'horizon', 'sun', 0x74eaff, 0.57, 'glacier', 'diamond'),
      path('Ice drift', 'deep', 'ice', 0xb7eaff, 0.45, 'meteor', 'glacier'),
      path('Outer orbit', 'moons', 'telescope', 0x67c7eb, 0.65, 'glacier', 'moonrise'),
    ],
  },
  {
    world: 'ember',
    paths: [
      path('Volcanic nightside', 'eclipse', 'ash', 0xff5d2f, 0.58, 'eruption', 'diamond'),
      path('Ash clouds', 'orbit', 'dust', 0xff9675, 0.47, 'storm', 'eruption'),
      path('Molten horizon', 'horizon', 'ash', 0xff7936, 0.62, 'meteor', 'eruption'),
    ],
  },
  {
    world: 'clockwork',
    paths: [
      path('Cloud tops', 'horizon', 'yard', 0xffd49a, 0.66, 'ark', 'storm'),
      path('Ring crossing', 'rings', 'ice', 0xffce8d, 0.53, 'glacier', 'convoy'),
      path('Outer moons', 'moons', 'yard', 0x87beff, 0.48, 'convoy', 'ark'),
    ],
  },
  {
    world: 'reef',
    paths: [
      path('Shattered moon', 'moons', 'ore', 0x6cf0d9, 0.48, 'crust', 'meteor'),
      path('Mineral belt', 'orbit', 'ore', 0xffbe86, 0.6, 'eruption', 'crust'),
      path('Deep passage', 'deep', 'dust', 0x78ded6, 0.55, 'crust', 'moonrise'),
    ],
  },
  {
    world: 'debris',
    paths: [
      path('Carrier graveyard', 'deep', 'wreck', 0xffbf93, 0.57, 'wreckage', 'convoy'),
      path('Debris field', 'orbit', 'wreck', 0xc3acff, 0.49, 'meteor', 'wreckage'),
      path('Lunar orbit', 'horizon', 'ore', 0xffe6c1, 0.61, 'wreckage', 'moonrise'),
    ],
  },
  {
    world: 'choir',
    paths: [
      path('Polar aurora', 'horizon', 'aurora', 0x9ca1ff, 0.55, 'storm', 'convoy'),
      path('Violet rings', 'rings', 'ore', 0xcfabff, 0.46, 'moonrise', 'storm'),
      path('Distant moons', 'moons', 'aurora', 0x96caff, 0.65, 'storm', 'meteor'),
    ],
  },
  {
    world: 'eclipse',
    paths: [
      path('Solar eclipse', 'eclipse', 'sun', 0xffd6a5, 0.48, 'moonrise', 'diamond'),
      path('Dark orbit', 'deep', 'telescope', 0x878ddd, 0.58, 'diamond', 'convoy'),
      path('Silver crescent', 'horizon', 'ice', 0xb2d0ff, 0.63, 'meteor', 'diamond'),
    ],
  },
  {
    world: 'hive',
    paths: [
      path('Industrial orbit', 'orbit', 'refinery', 0xffac56, 0.51, 'terminal', 'convoy'),
      path('Foundry rings', 'rings', 'refinery', 0xff9745, 0.63, 'ark', 'terminal'),
      path('Asteroid clusters', 'moons', 'wreck', 0xffbb75, 0.45, 'crust', 'terminal'),
    ],
  },
  {
    world: 'eventide',
    paths: [
      path('Gravitational lens', 'deep', 'lens', 0x887aff, 0.64, 'moonrise', 'tidal-star'),
      path('Collapsing star', 'eclipse', 'lens', 0xff9676, 0.49, 'tidal-star', 'diamond'),
      path('Final approach', 'horizon', 'lens', 0xbca0ff, 0.54, 'tidal-star', 'meteor'),
    ],
  },
  {
    world: 'crown',
    paths: [
      path('Fracture line', 'horizon', 'wreck', 0xffb665, 0.54, 'wreckage', 'crust'),
      path('Fallen capitals', 'orbit', 'yard', 0xffda92, 0.42, 'terminal', 'wreckage'),
      path('Cinder belt', 'rings', 'ore', 0xff8050, 0.61, 'eruption', 'wreckage'),
    ],
  },
  {
    world: 'mirror',
    paths: [
      path('Twin sunrise', 'horizon', 'ice', 0x66eeff, 0.51, 'glacier', 'storm'),
      path('Frozen reflections', 'moons', 'telescope', 0xabafff, 0.62, 'glacier', 'terminal'),
      path('Silver tide', 'eclipse', 'sun', 0xeab6ff, 0.46, 'glacier', 'ark'),
    ],
  },
  {
    world: 'migration',
    paths: [
      path('Nursery clouds', 'rings', 'aurora', 0x5bffd5, 0.44, 'storm', 'crust'),
      path('Night current', 'deep', 'dust', 0xa383ff, 0.57, 'ark', 'moonrise'),
      path('Whale song', 'horizon', 'aurora', 0x73caff, 0.64, 'diamond', 'storm'),
    ],
  },
  {
    world: 'light',
    paths: [
      path('Sun forge', 'eclipse', 'yard', 0xffca71, 0.55, 'eruption', 'terminal'),
      path('The scaffolds', 'orbit', 'station', 0xffe6ae, 0.48, 'terminal', 'diamond'),
      path('Heart of dawn', 'horizon', 'sun', 0xff9868, 0.68, 'eruption', 'convoy'),
    ],
  },
];
