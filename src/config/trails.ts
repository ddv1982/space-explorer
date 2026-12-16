import type { Surface } from './surfaces';

export type Trail = {
  name: string;
  clue: string;
  memory: string;
  species: string;
  behaviour: string;
};

export const trails: Record<Surface['event'], Trail> = {
  shoal: {
    name: 'Veil of glass',
    clue: 'Brake beneath the falls. Watch the water part.',
    memory: 'A path of blue crystals leads to a cabin carved into the spray. The ferryman kept a lamp here.',
    species: 'Mist swallow',
    behaviour: 'The flock nests on the dry side of falling water.',
  },
  leviathan: {
    name: 'Breathing ice',
    clue: 'Glide beside the great shadow without boosting.',
    memory: 'The ice sings with two pulses. A mother is teaching her calf the way to open water.',
    species: 'Shelf glider',
    behaviour: 'A warm wake beneath the ice betrays the glider before its fins appear.',
  },
  embers: {
    name: 'Obsidian run',
    clue: 'Race the eruption. Boost across the cooling seam.',
    memory: 'A road of volcanic glass preserves the wheel marks of the last foundry crew.',
    species: 'Cinder kite',
    behaviour: 'It circles where the rising ash is warmest, folding its wings before each eruption.',
  },
  clock: {
    name: 'The escapement',
    clue: 'Stop between the gears to let them mesh.',
    memory: 'The city wakes one gear at a time. An engineer has signed the first tooth of every wheel.',
    species: 'Brass swift',
    behaviour: 'It returns to the same gear every twelfth revolution.',
  },
  nursery: {
    name: 'Nursery lights',
    clue: 'Coast gently until the young rays gather.',
    memory: 'One by one the lanterns open. Their light is the colour of the hatchlings’ wings.',
    species: 'Lantern ray',
    behaviour: 'A parent dims its light to let the smallest hatchling lead.',
  },
  beacon: {
    name: 'Buried quarter',
    clue: 'Stop in the lee of the storm to ground the cable.',
    memory: 'The shelter lights come on. A train glides quietly beneath the dunes.',
    species: 'Sand diver',
    behaviour: 'It shelters under the hull when the dust rises.',
  },
  choir: {
    name: 'Cathedral of sound',
    clue: 'Cross all three singing spires in one direction.',
    memory: 'The last chord opens a chamber full of tuning forks, one for each lost ship.',
    species: 'Tuning moth',
    behaviour: 'Its wings vibrate in sympathy with the crystal nearest the ground.',
  },
  windows: {
    name: 'The long eclipse',
    clue: 'Set local time to dusk beneath the dark moon.',
    memory: 'A hidden city outlines the shadow. The windows are signals from a night ferry.',
    species: 'Penumbra owl',
    behaviour: 'It navigates by the last sliver of sunlight around the moon.',
  },
  sails: {
    name: 'Sailmaker’s reach',
    clue: 'Set local time to day to unfurl the mirrors.',
    memory: 'Sunlight fills the gold sails. One lifts free with a chart of the whole system.',
    species: 'Golden skater',
    behaviour: 'Thin metallic scales turn with the sun like tiny mirrors.',
  },
  gravity: {
    name: 'The upside down',
    clue: 'Boost along the underside of the floating ridge.',
    memory: 'Under the mountain a compass points up. There is a second set of tracks above yours.',
    species: 'Inversion tern',
    behaviour: 'It dives up into the stone and falls back into the sky.',
  },
  garden: {
    name: 'Houses in the rain',
    clue: 'Fly low beneath the waterfall to wake the harbour.',
    memory: 'The falls split around floating gardens. A gardener waves from a bridge of roots.',
    species: 'Petal whale',
    behaviour: 'It carries the seeds of an entire forest between the floating islands.',
  },
  suns: {
    name: 'Between sunsets',
    clue: 'Set local time to dusk and brake on the mirror sea.',
    memory: 'Both suns meet in still water. A submerged observatory opens its shutters.',
    species: 'Mirror fin',
    behaviour: 'Its reflection turns a fraction of a second before it does.',
  },
  migration: {
    name: 'The long flight',
    clue: 'Climb into the migrating family’s slipstream.',
    memory: 'The calf leaves your wing and finds its mother. The whole pod banks to let you through.',
    species: 'Cloud calf',
    behaviour: 'Young calves learn their routes by flying in the wake of a larger shadow.',
  },
  dawn: {
    name: 'All the way home',
    clue: 'Reach the ridge at dawn to receive the fleet.',
    memory: 'A reply arrives from every harbour you restored. For once the signal is exactly on time.',
    species: 'Dawn messenger',
    behaviour: 'It follows the first departing ship until its light is lost in the sun.',
  },
};
