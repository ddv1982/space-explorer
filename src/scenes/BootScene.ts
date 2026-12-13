import Phaser from 'phaser';
import { story } from '@/config/story/catalog';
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
      if (
        !Array.isArray(data?.levels) ||
        !data.levels.length ||
        data.story?.chapters?.length !== data.levels.length ||
        !data.story?.opening?.length ||
        !data.story.script ||
        !data.story.recordings ||
        !data.story.voices
      )
        return showLoadRetry(this, 'Campaign');
      Object.assign(story, data.story);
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
