import type { EnemyType, WaveFormation } from './LevelsConfig';

// Seconds of travel. During a flyby, placed formations take the place of ambient spawns.
// Scripted section waves and hazards keep running, even if the ship never goes near the landmark.
function flyby(
  start: number,
  name: string,
  discovery: string,
  patrol?: [type: EnemyType, formation: WaveFormation, lane: number, count: number]
) {
  return { start, name, discovery, patrol };
}
export type Flyby = ReturnType<typeof flyby>;

export const EXPEDITION = [
  {
    log: 'Six days since Kestrel vanished. Her forecast is dated tomorrow. Frontier Command has closed the route to Mira Shoal.',
    sites: [
      flyby(11, 'Silent dock', 'Six days ago the dock logged a departure. Today it logged the same ship coming in.'),
      flyby(23, 'Ice trail', 'Drive plasma is trapped inside the ice.', ['scout', 'column', 5, 3]),
      flyby(64, 'Kestrel wake', 'Two sets of exhaust prints. One carries Veyra’s command code.'),
    ],
  },
  {
    log: 'The gate sent the forecast back six days. The ice held it for five. Ash in the relay points to Cinderreach.',
    sites: [
      flyby(5, 'Tide gauge', 'The tide rises whenever the gate opens.', ['scout', 'pincer', 3, 4]),
      flyby(24, 'Mirror pool', 'Under the ice, a brass plate reads “KEEPER • WEATHER RELAY 01”.', [
        'dodger',
        'line',
        1,
        3,
      ]),
      flyby(40, 'Ash plume', 'These grains match Cinderreach basalt.', ['scout', 'column', 3, 4]),
    ],
  },
  {
    log: 'A flight recorder in the ash keeps time with Gearhaven.',
    sites: [
      flyby(8, 'Safe channel', 'The storm goes quiet between two pulses.'),
      flyby(23, 'Cinder cone', 'A ship is sheltering inside the caldera.', ['diver', 'vee', 5, 3]),
      flyby(47, 'Black box', 'The recorder ticks in Gearhaven time.', ['swarm', 'ring', 3, 6]),
    ],
  },
  {
    log: 'Veyra lost 37 ships following a warning. Her blockade keeps the rest away from the gate. Red coral on the gears leads to Korra Vale.',
    sites: [
      flyby(9, 'Pendulum', 'The moon loses a second every orbit.'),
      flyby(26, 'Dead gear', 'There is coral inside the gearbox.', ['lancer', 'column', 1, 2]),
      flyby(56, 'Lock teeth', 'Forty departure stamps. Three arrivals. A child has drawn the others in pencil.', [
        'fighter',
        'echelon',
        6,
        4,
      ]),
    ],
  },
  {
    log: 'The reef grew around a courier drone. Its last delivery was to Bastion Fall.',
    sites: [
      flyby(7, 'Coral gate', 'A cable leads from the nursery to a socket marked KEEPER.'),
      flyby(28, 'Brood spiral', 'The spiral is a nursery, warm at its core.', ['splitter', 'column', 5, 2]),
      flyby(54, 'Drone husk', 'The drone carried medicine to Bastion.', ['swarm', 'ring', 2, 5]),
    ],
  },
  {
    log: 'Bastion evacuated before impact. A choir on Vesper Nine guided the survivors.',
    sites: [
      flyby(9, 'Escape pod', 'The pod was launched empty as a decoy.', ['fighter', 'echelon', 6, 3]),
      flyby(31, 'Hull breach', 'Every airlock opened from the inside.'),
      flyby(57, 'Rescue band', 'Vesper Nine is calling the lifeboats.', ['bomber', 'column', 1, 2]),
    ],
  },
  {
    log: 'ECHO used to fly aboard Kestrel. Now the choir shows our ship arriving too late. Its last note points to Umbral Rook.',
    sites: [
      flyby(7, 'First voice', 'The low note is a distance.', ['scout', 'pincer', 3, 4]),
      flyby(31, 'Counterpoint', 'The harmony gives a bearing.', ['lancer', 'line', 5, 2]),
      flyby(48, 'Last note', 'Three notes make a map through the eclipse.', ['scout', 'pincer', 3, 4]),
    ],
  },
  {
    log: 'The convoy slipped through the eclipse. Its transponders are inside Hive Lathe.',
    sites: [
      flyby(9, 'Shadow line', 'The missing convoy is in the moon’s shadow.', ['fighter', 'column', 6, 3]),
      flyby(29, 'Convoy wake', 'A Warden scans each engine flare. The convoy cut its drives and drifted past.'),
      flyby(53, 'Transponder', 'The same ID is moving on two frequencies.'),
    ],
  },
  {
    log: 'The hive copied every ship’s call but one. Kestrel is still transmitting from Omega Spire.',
    sites: [
      flyby(
        10,
        'Outer cell',
        'The walls repeat the keeper’s order. The Harvesters are making tethers as well as sails.'
      ),
      flyby(31, 'Empty shell', 'Our own call comes back a second early.', ['swarm', 'wall', 3, 18]),
      flyby(53, 'Foundry', 'Only the signal from Omega Spire is live.'),
    ],
  },
  {
    log: 'Kestrel was holding the gate for the fleet. Her signal leads beyond the Veil.',
    sites: [
      flyby(6, 'Event horizon', 'The gate is drawing power from a ship.', ['swarm', 'echelon', 6, 4]),
      flyby(40, 'Flight deck', 'The last log is signed by Kestrel’s pilot.'),
      flyby(70, 'Home vector', 'The fleet has a clear path home.', ['fighter', 'pincer', 3, 4]),
    ],
  },
  {
    log: 'The capital broke apart to seal a breach. A request for relief repeats from the other side. Nobody has signed the watch book in years.',
    sites: [
      flyby(8, 'Falling library', 'The last entry reads “Shell defence override denied”. The page is worn through.'),
      flyby(36, 'Crown mint', 'These coins show two suns.', ['gunship', 'pincer', 2, 2]),
      flyby(71, 'Palace keel', 'A distress call is coming from the mirror.'),
    ],
  },
  {
    log: 'Kestrel kept the original ECHO. My copy crossed in the gaps between flashes. Our logs diverge at Lumen Gate.',
    sites: [
      flyby(6, 'The second dawn', 'The second sun rises eight seconds late.'),
      flyby(32, 'Empty cabin', 'It is our cockpit, down to the scratches.', ['dodger', 'braid', 3, 4]),
      flyby(67, 'A low note', 'The ocean is answering a call from orbit.'),
    ],
  },
  {
    log: 'The keeper ordered the harvest to keep the warning network alive. The Wardens still defend its shell. We have to break it.',
    sites: [
      flyby(7, 'Feeding ground', 'The youngest rays follow the blue plankton.'),
      flyby(39, 'Rusting barb', 'The harpoons bear the mark of the Architect.'),
      flyby(74, 'Deep chorus', 'An adult answers from beyond the veil.'),
    ],
  },
  {
    log: 'The shell is open. Kestrel has a way home. The rest depends on who takes the watch.',
    sites: [
      flyby(8, 'Sun sail', 'The sails were folded against the light.'),
      flyby(38, 'Flight recorder', 'One entry repeats every morning. “Request permission to stand down.”', [
        'fighter',
        'pincer',
        3,
        4,
      ]),
      flyby(77, 'The first window', 'Kestrel is waiting on the other side.'),
    ],
  },
];
