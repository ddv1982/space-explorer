import type { Surface } from './surfaces';

// Eastbound survey positions. The three roles are a photograph, a working
// instrument and a return passage. Phases follow the local clock.
export type Sight = [longitude: number, phase: 0 | 1 | 2 | 3, title: string, detail: string];
export const sights: Record<Surface['event'], [Sight, Sight, Sight]> = {
  shoal: [
    [1250, 3, 'Curtain of rain', 'Catch the green curtains trailing into the white water.'],
    [9000, 0, 'The sluice', 'Turn the old floodgates. Clear water feeds the harbour lamps.'],
    [13650, 2, 'Behind the falls', 'A channel runs behind the curtain of spray.'],
  ],
  leviathan: [
    [1700, 0, 'Below the floes', 'Watch a leviathan break the blue light beneath the ice.'],
    [7800, 1, 'Warm spring', 'Free the trapped heat. The nursery thaws under a quieter sky.'],
    [14100, 3, 'Ice chute', 'Slip through the crack left in the shelf.'],
  ],
  embers: [
    [2250, 2, 'Crater fire', 'Frame the falling embers against the ash plume.'],
    [10400, 3, 'Basalt veins', 'Release the coolant. The brightest channels crust over.'],
    [12700, 0, 'Kiln road', 'A hollow lava tube leads under the caldera.'],
  ],
  clock: [
    [1500, 1, 'The noon train', 'Watch the brass wheels turn as the harbour traffic passes.'],
    [7900, 2, 'Lost minute', 'Restart the escapement. The docks light up one by one.'],
    [12950, 3, 'Night freight', 'Follow the service rails under the floating docks.'],
  ],
  nursery: [
    [1600, 3, 'First bloom', 'Frame the lantern trees above their reflections.'],
    [7950, 0, 'The seed bed', 'Direct warm water to the roots. The canopy wakes.'],
    [12700, 1, 'Coral doorway', 'An arch among the roots shelters a shortcut.'],
  ],
  beacon: [
    [1300, 2, 'A hull in the sand', 'Wait for the dust to slip past the buried hull.'],
    [7700, 0, 'Deep well', 'Clear the intake. The dust subsides and shelter lights return.'],
    [13450, 3, 'Caravan trail', 'The old caravan markers lead down into the canyon.'],
  ],
  choir: [
    [2200, 3, 'Falling stars', 'Catch a meteor passing the crystal spires.'],
    [7550, 2, 'Resonance chamber', 'Tune the chamber. Light travels from crystal to crystal.'],
    [13000, 0, 'Silent fissure', 'Follow the low note through the ridge.'],
  ],
  windows: [
    [1600, 3, 'City of shade', 'Frame the eclipse above the bridge.'],
    [7450, 2, 'Night ferries', 'Wake the ferries. Lanterns signal across the harbour.'],
    [12700, 0, 'Pilgrim steps', 'Follow the lanterns below the cathedral.'],
  ],
  sails: [
    [2450, 1, 'Sails of gold', 'Watch sunlight move along the collectors.'],
    [7600, 0, 'First current', 'Align the collectors. Lines of power cross the valley.'],
    [13250, 2, 'The cableway', 'Ride beneath the energy conduits.'],
  ],
  gravity: [
    [1350, 3, 'The suspended sea', 'Catch the debris moving against the stars.'],
    [8040, 1, 'Keel stone', 'Balance the field. The floating rocks settle into orbit.'],
    [12700, 2, 'Inverted arch', 'Dust falling upwards reveals the path.'],
  ],
  garden: [
    [2350, 0, 'Garden mist', 'Catch dawn breaking through the falling water.'],
    [7450, 1, 'The aqueduct', 'Redirect the springs. Mist and pollen return to the canopy.'],
    [12850, 2, 'Sunken arcade', 'Glide through the flooded sanctuary.'],
  ],
  suns: [
    [1300, 2, 'Parallel sunsets', 'Frame both suns at the edge of the mirror ocean.'],
    [8050, 1, 'Split light', 'Align the mirrors. Two paths of light reach the islands.'],
    [14350, 0, 'Prism run', 'Take the path between the reflected suns.'],
  ],
  migration: [
    [2450, 0, 'First wing', 'Watch young rays lift above the clouds.'],
    [7650, 2, 'Sky crossing', 'Clear the migration channel. The flock returns.'],
    [14000, 3, 'Sleeping current', 'Ride the sheltered current beneath the nursery.'],
  ],
  dawn: [
    [1450, 0, 'The answering light', 'Catch the moment dawn reaches the lighthouse.'],
    [7650, 1, 'Last mirror', 'Focus the final beam. The restored harbours answer together.'],
    [12800, 2, 'Path of the keepers', 'Take the passage built by the first keepers.'],
  ],
};
