/** A sector's three approaches share its destination, patrols and discovery timetable. */
type Track = 'horizon' | 'rings' | 'moons' | 'orbit' | 'eclipse' | 'deep';
type Landmark =
  'station' | 'yard' | 'wreck' | 'refinery' | 'telescope' | 'ice' | 'ore' | 'dust' | 'ash' | 'aurora' | 'lens' | 'sun';
export interface FlightPath {
  name: string;
  track: Track;
  landmark: Landmark;
  light: number;
}
function path(name: string, track: Track, landmark: Landmark, light: number): FlightPath {
  return { name, track, landmark, light };
}
interface SectorPaths {
  world: string;
  paths: readonly [FlightPath, FlightPath, FlightPath];
}
export const SECTOR_PATHS: readonly SectorPaths[] = [
  {
    world: 'aurora',
    paths: [
      path('Atmospheric sunrise', 'horizon', 'aurora', 0x69caff),
      path('Orbital station', 'orbit', 'station', 0x89d7fe),
      path('Moon flyby', 'moons', 'ice', 0xa2c8ff),
    ],
  },
  {
    world: 'tideglass',
    paths: [
      path('Ocean horizon', 'horizon', 'sun', 0x74eaff),
      path('Ice drift', 'deep', 'ice', 0xb7eaff),
      path('Outer orbit', 'moons', 'telescope', 0x67c7eb),
    ],
  },
  {
    world: 'ember',
    paths: [
      path('Volcanic nightside', 'eclipse', 'ash', 0xff5d2f),
      path('Ash clouds', 'orbit', 'dust', 0xff9675),
      path('Molten horizon', 'horizon', 'ash', 0xff7936),
    ],
  },
  {
    world: 'clockwork',
    paths: [
      path('Cloud tops', 'horizon', 'yard', 0xffd49a),
      path('Ring crossing', 'rings', 'ice', 0xffce8d),
      path('Outer moons', 'moons', 'yard', 0x87beff),
    ],
  },
  {
    world: 'reef',
    paths: [
      path('Shattered moon', 'moons', 'ore', 0x6cf0d9),
      path('Mineral belt', 'orbit', 'ore', 0xffbe86),
      path('Deep passage', 'deep', 'dust', 0x78ded6),
    ],
  },
  {
    world: 'debris',
    paths: [
      path('Carrier graveyard', 'deep', 'wreck', 0xffbf93),
      path('Debris field', 'orbit', 'wreck', 0xc3acff),
      path('Lunar orbit', 'horizon', 'ore', 0xffe6c1),
    ],
  },
  {
    world: 'choir',
    paths: [
      path('Polar aurora', 'horizon', 'aurora', 0x9ca1ff),
      path('Violet rings', 'rings', 'ore', 0xcfabff),
      path('Distant moons', 'moons', 'aurora', 0x96caff),
    ],
  },
  {
    world: 'eclipse',
    paths: [
      path('Solar eclipse', 'eclipse', 'sun', 0xffd6a5),
      path('Dark orbit', 'deep', 'telescope', 0x878ddd),
      path('Silver crescent', 'horizon', 'ice', 0xb2d0ff),
    ],
  },
  {
    world: 'hive',
    paths: [
      path('Industrial orbit', 'orbit', 'refinery', 0xffac56),
      path('Foundry rings', 'rings', 'refinery', 0xff9745),
      path('Asteroid clusters', 'moons', 'wreck', 0xffbb75),
    ],
  },
  {
    world: 'eventide',
    paths: [
      path('Gravitational lens', 'deep', 'lens', 0x887aff),
      path('Collapsing star', 'eclipse', 'lens', 0xff9676),
      path('Final approach', 'horizon', 'refinery', 0xbca0ff),
    ],
  },
];
