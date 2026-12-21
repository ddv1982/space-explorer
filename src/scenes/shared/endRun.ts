import type Phaser from 'phaser';
import { finishRun } from '@/systems/expedition/records';
import { consumeAutosaveWarning, getPlayerState, getRunSummary } from '@/systems/PlayerState';
import { gameAlert } from '@/ui/dom';
import { advanceScene } from '../sceneRegistry';

// Commit before the first optional presentation download. Resizes and
// retries reuse the same result, including the original best-score verdict.
export function endRun(scene: Phaser.Scene, target: 'Epilogue' | 'Victory' | 'GameOver') {
  const score = getRunSummary(scene.registry).finalScore;
  const result = finishRun(getPlayerState(scene.registry), score, target !== 'GameOver', scene.registry);
  gameAlert('save-warning', consumeAutosaveWarning(scene.registry));
  return advanceScene(scene, target, result);
}
