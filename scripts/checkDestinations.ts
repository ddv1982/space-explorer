import type { destinations } from '../src/config/destinations.ts';
import { SECTOR_PATHS } from '../src/config/flightPaths.ts';
import type { Surface } from '../src/config/surfaces.ts';

// Validate before emitting the immutable catalogue. The browser verifies the
// exact approved bytes with Fetch integrity before populating any live tables.
export function checkDestinations(data: typeof destinations) {
  if (
    !Array.isArray(data?.surfaces) ||
    !data.groups?.length ||
    !data.milestones?.length ||
    !data.hints?.arrival ||
    !Array.isArray(data.constellations) ||
    !data.constellations.every((pair) =>
      [pair?.[1], pair?.[2]].every((voice) => voice && [0, 1, 2].includes(voice[3]))
    ) ||
    !data.encounters ||
    !data.bounds?.length ||
    !data.vents?.length ||
    !data.clockFaces?.length ||
    !data.skyCounts ||
    !data.roaming?.length ||
    !data.scenes?.farWake ||
    !data.chatter?.front ||
    !data.gearFrames?.ram ||
    !Object.values(data.undercarriage).every((fitting) => fitting.mass > 0) ||
    !data.surfaceShaders?.ground ||
    !data.surfaceShaders.landmark ||
    !data.surfaceShaders.shadow ||
    !data.surfaceShaders.waterfall ||
    !data.surfaceShaders.worldIds ||
    !data.surfaceShaders.firmament ||
    !data.surfaceShaders.landscape ||
    data.surfaces.length !== SECTOR_PATHS.length ||
    !data.surfaces.every((world: Surface, i) => {
      const plan = data.trails?.[world?.event];
      return (
        world?.history &&
        data.constellations.some((pair) => pair?.[1]?.[0] === i + 1 || pair?.[2]?.[0] === i + 1) &&
        world.grip > 0 &&
        world.strata &&
        world.speciesFrame?.frameWidth &&
        world.speciesFrame.frameHeight &&
        data.local?.[world.event] &&
        world.music?.lead?.length &&
        world.music.pulse?.length &&
        data.regions?.[world.event] &&
        data.waterMotion?.[world.event]?.length === 4 &&
        data.spectra?.[world.event]?.length === 4 &&
        data.air?.[world.event]?.length === 3 &&
        data.sights?.[world.event]?.length === 3 &&
        world.front?.result &&
        world.reply &&
        plan?.arrival &&
        plan.reveal?.length === 2 &&
        plan.steps?.length &&
        Array.isArray(plan.crests) &&
        plan.span?.length === 2 &&
        plan.echo?.length === 2 &&
        plan.beat > 0 &&
        plan.relics?.length === 3 &&
        data.vehicles?.[world.vehicle] &&
        world.clues?.length === 3 &&
        world.samples?.every((k) => data.minerals?.[k] && data.veins?.[k]?.length === 3)
      );
    })
  )
    throw new Error('Incomplete surface catalogue');
}
