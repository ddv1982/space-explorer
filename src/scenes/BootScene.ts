import { fleetCatalog } from '@/config/fleetCatalog';
import { PLANET_INTERMISSION_PROFILES } from '@/config/planetProfiles';
import { shaders } from '@/config/shaders';
import { SFX } from '@/systems/audio/sfx/recipes';
import { SECTOR_PATHS } from '@/config/flightPaths';
import { EXPEDITION } from '@/config/expedition';
import { CROSSINGS } from '@/config/crossings';
import Phaser from 'phaser';
import { story } from '@/config/story/catalog';
import { LEVELS, campaignUrl } from '@/config/levels/registry';
import { showLoadRetry } from '@/ui/loadRetry';

export class BootScene extends Phaser.Scene {
  private preloadTransitionStarted = false;

  constructor() {
    super({ key: 'Boot' });
  }

  init(): void {
    this.preloadTransitionStarted = false;
  }

  preload() {
    if (campaignUrl && !LEVELS.length) this.load.json('campaign', campaignUrl);
  }

  create(): void {
    if (campaignUrl && !LEVELS.length) {
      const data = this.cache.json.get('campaign');
      this.cache.json.remove('campaign');
      if (
        !Array.isArray(data?.levels) ||
        !data.levels.length ||
        ![data.paths, data.sites, data.crossings, data.planets].every(
          (rows) => Array.isArray(rows) && rows.length === data.levels.length
        ) ||
        !data.paths.every((path: (typeof SECTOR_PATHS)[number]) => path?.daylight?.length === 3 && path.crossing) ||
        data.story?.chapters?.length !== data.levels.length ||
        !data.story?.opening?.length ||
        !data.fleetCatalog?.branches?.hp ||
        !data.fleetCatalog.commander?.vanguard ||
        !data.fleetCatalog.equipment?.Prism ||
        !data.fleetCatalog.sprites?.length ||
        data.fleetCatalog.worlds?.length !== data.levels.length ||
        !data.fleetCatalog.orbit?.tracks?.horizon?.entry ||
        !data.fleetCatalog.orbit.traffic?.ark ||
        !data.fleetCatalog.orbit.craft?.ark ||
        !data.fleetCatalog.orbit.structures?.yard ||
        !data.fleetCatalog.patrols?.wings ||
        !data.fleetCatalog.patrols.calls ||
        !data.fleetCatalog.fittings?.barrage ||
        !data.fleetCatalog.guns?.lance ||
        !data.fleetCatalog.standard ||
        !data.fleetCatalog.commanders?.length ||
        !data.fleetCatalog.hulls?.vanguard ||
        !data.fleetCatalog.upgrades?.length ||
        !data.fleetCatalog.slots?.length ||
        !data.fleetCatalog.resonances ||
        !data.fleetCatalog.echoes?.length ||
        !data.story.log?.fold ||
        !data.story.crossing?.clear ||
        !data.story.script ||
        !data.story.recordings ||
        !data.story.voices ||
        !data.shaders?.hullLighting ||
        !data.shaders.atmosphere ||
        !data.sounds?.playerShot ||
        !data.sounds.uiClick
      )
        return showLoadRetry(this, 'Campaign');
      Object.assign(PLANET_INTERMISSION_PROFILES, data.planets);
      Object.assign(shaders, data.shaders);
      Object.assign(SFX, data.sounds);
      Object.assign(fleetCatalog, data.fleetCatalog);
      Object.assign(story, data.story);
      Object.assign(SECTOR_PATHS, data.paths);
      Object.assign(EXPEDITION, data.sites);
      Object.assign(CROSSINGS, data.crossings);
      LEVELS.push(...data.levels);
    }
    // Phaser only calls create after this scene's loader has completed, including
    // the empty-queue case, so no synthetic boot delay is needed.
    if (this.preloadTransitionStarted) {
      return;
    }

    this.preloadTransitionStarted = true;
    this.scene.start('Preload');
  }
}
