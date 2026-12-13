import Phaser from 'phaser';
import { LEVELS, campaignUrl } from '@/config/levels/registry';
import { showLoadRetry } from '@/utils/shipyardAssets';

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
      if (!Array.isArray(data) || !data.length) return showLoadRetry(this, 'Campaign');
      LEVELS.push(...data);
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
