import type { pausedCanvas } from '../shared/pausedCanvas';
import { audioManager } from '@/systems/AudioManager';
import { Landing, landingBeat, boardingSeconds } from '@/systems/exploration/landing';
import { flightSound } from './flightSound';
import { flightControls } from './flightControls';

export function surfaceFlight(
  screen: ReturnType<typeof pausedCanvas>,
  layer: HTMLElement,
  title: HTMLElement,
  pose: Landing,
  still: boolean,
  score: () => void
) {
  const controls = still ? undefined : flightControls(screen, layer);
  const ground = !pose.rover.spec.lift;
  let elapsed = 0;
  let sound = still ? undefined : flightSound(pose);
  if (!still) {
    audioManager.flight.prepare('descent');
    if (ground) audioManager.flight.prepare('touchdown');
    audioManager.flight.prepare('recall');
  }
  function stop() {
    controls?.hide();
    sound?.stop();
    sound = undefined;
    audioManager.flight.stop();
  }
  return {
    controls,
    park() {
      stop();
      if (pose.progress < 0.32) score();
      pose.kind = 'parked';
      pose.sample(1);
    },
    depart(board: boolean, cut: boolean) {
      pose.depart(board, cut);
      if (!controls) return;
      controls.button.hidden = false;
      sound = flightSound(pose);
      if (pose.kind !== 'board') audioManager.flight.play('recall');
    },
    step(dt: number) {
      const from = pose.progress;
      if (!pose.leaving) elapsed += dt;
      const duration = pose.kind === 'board' ? boardingSeconds : pose.pickup ? 4.2 : 3;
      const to = pose.leaving ? Math.max(0, from - (still ? 1 : dt / duration)) : still ? 1 : landingBeat(elapsed);
      pose.sample(to);
      if (!pose.leaving) title.hidden = to > 0.25;
      sound?.step(from, to);
      if (from < 0.32 && to >= 0.32) score();
      if (from > 0.34 && to <= 0.34) audioManager.startMusic('ambient');
      return pose.leaving ? to === 0 : to === 1;
    },
    stop,
    destroy() {
      stop();
      controls?.destroy();
    },
  };
}
