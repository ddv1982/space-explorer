import { campaignTables } from '@/campaign';
import Phaser from 'phaser';
import { LEVELS, campaignIntegrity, campaignUrl } from '@/config/levels/registry';
import { showLoadRetry } from '@/ui/loadRetry';
import { catalogue } from './shared/catalogue';

export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: 'Boot' });
  }

  async create() {
    if (campaignUrl && !LEVELS.length) {
      // A stale or truncated response fails before any shared table changes.
      let data;
      try {
        data = await catalogue(campaignUrl, campaignIntegrity);
      } catch {
        return showLoadRetry(this, 'Campaign');
      }
      for (const [key, table] of Object.entries(campaignTables)) Object.assign(table, data[key]);
      LEVELS.push(...data.levels);
    }
    this.scene.start('Preload');
  }
}
