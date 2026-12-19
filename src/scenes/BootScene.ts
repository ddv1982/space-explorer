import { fleetCatalog } from '@/config/fleetCatalog';
import { PLANET_INTERMISSION_PROFILES } from '@/config/planetProfiles';
import { shaders } from '@/config/shaders';
import { SFX } from '@/systems/audio/sfx/recipes';
import { SECTOR_PATHS } from '@/config/flightPaths';
import { EXPEDITION } from '@/config/expedition';
import { CROSSINGS } from '@/config/crossings';
import Phaser from 'phaser';
import { story } from '@/config/story/catalog';
import { LEVELS, campaignIntegrity, campaignUrl } from '@/config/levels/registry';
import { showLoadRetry } from '@/ui/loadRetry';

export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: 'Boot' });
  }

  async create() {
    if (campaignUrl && !LEVELS.length) {
      // A stale or truncated response fails before any shared table changes.
      let data;
      try {
        const response = await fetch(campaignUrl, { integrity: campaignIntegrity });
        data = await response.json();
      } catch {
        return showLoadRetry(this, 'Campaign');
      }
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
    this.scene.start('Preload');
  }
}
