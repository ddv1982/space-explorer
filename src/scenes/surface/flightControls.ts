import { audioManager } from '@/systems/AudioManager';
import type { pausedCanvas } from '../shared/pausedCanvas';
import { cinematicButton, relabel } from '@/ui/cinematic';

// A cinematic can be skipped while frozen. Wake Phaser before handing
// control to another scene, even when the skip was a DOM click.
export function flightControls(screen: ReturnType<typeof pausedCanvas>, layer: HTMLElement) {
  let paused = false;
  function toggle() {
    paused = !paused;
    relabel(button, paused ? 'Resume' : 'Pause');
    audioManager.setPaused('gameplay', paused);
    if (paused) screen.pause();
    else screen.resume();
  }
  const button = cinematicButton('Pause', 'Escape P', toggle, 'field__flight-pause');
  layer.append(button);
  return {
    button,
    get paused() {
      return paused;
    },
    hide() {
      if (paused) toggle();
      button.hidden = true;
    },
    destroy() {
      if (paused) toggle();
      button.remove();
    },
  };
}
