import type Phaser from 'phaser';
import { audioManager } from '@/systems/AudioManager';
import { pausedCanvas } from '../shared/pausedCanvas';
import { key } from './key';

// A cinematic can be skipped while frozen. Wake Phaser before handing
// control to another scene, even when the skip was a DOM click.
export function flightControls(scene: Phaser.Scene, layer: HTMLElement) {
  const screen = pausedCanvas(scene);
  let paused = false;
  function toggle() {
    paused = !paused;
    button.textContent = paused ? 'Resume' : 'Pause';
    audioManager.setPaused('gameplay', paused);
    if (paused) screen.pause();
    else screen.resume();
  }
  const button = key('Pause', toggle, 'field__flight-pause');
  layer.append(button);
  return {
    button,
    toggle,
    get paused() {
      return paused;
    },
    hide() {
      if (paused) toggle();
      button.hidden = true;
    },
    destroy() {
      if (paused) toggle();
      screen.destroy();
      button.remove();
    },
  };
}
