import type Phaser from 'phaser';
import { consumeAutosaveWarning, getPlayerState } from '@/systems/PlayerState';
import { persistCampaignAutosave } from '@/systems/expedition/progression';
import type { CrossingStage } from '@/systems/SaveSlotStorage';
import { gameAlert } from '@/ui/dom';

export function checkpoint(scene: Phaser.Scene, stage?: CrossingStage, drive?: boolean) {
  const { registry } = scene;
  persistCampaignAutosave(registry, getPlayerState(registry), stage, drive);
  gameAlert('save-warning', consumeAutosaveWarning(registry));
}
