import { navigate } from '@/ui/navigation';
import { modeNames } from '@/systems/expedition/modes';
import type { RunScoreResult } from '@/config/personalBest';
import Phaser from 'phaser';
import { getLevelConfig } from '../config/LevelsConfig';
import { audioManager } from '../systems/AudioManager';
import { shouldShowTouchHints } from '../systems/hardwareKeyboardDetection';
import { ParallaxBackground } from '../systems/ParallaxBackground';
import { getPlayerState, getRunSummary } from '../systems/PlayerState';
import { getViewportLayout } from '../utils/layout';
import { isTouchMobileDevice } from '../utils/device';
import { h, liveRegion, mountUiLayer } from '../ui/dom';
import { bestScoreNote, countUp, formatScore, statCell } from '../ui/summary';
import { startFreshRun, startExpedition } from './shared/startRun';
import { getDeathCauseText } from './gameOverScene/deathCause';
import { addDriftingMotes, addEdgeVignette, summaryOrbit } from './shared/runSummaryPresentation';
import { registerRestartOnResize } from './shared/registerRestartOnResize';

type TerminalAction = 'retry' | 'menu';

/** Enter / R retry and Escape / M return to the menu; held, repeated or chorded keys never do. */
function shortcutFor(event: KeyboardEvent): TerminalAction | null {
  if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) return null;
  if (event.target instanceof Element && event.target.closest('input, select, textarea, [contenteditable="true"]')) {
    return null;
  }
  if (event.code === 'Enter' || event.code === 'KeyR') return 'retry';
  if (event.code === 'Escape' || event.code === 'KeyM') return 'menu';
  return null;
}

export class GameOverScene extends Phaser.Scene {
  private parallax!: ParallaxBackground;
  private transitionQueued = false;

  constructor() {
    super({ key: 'GameOver' });
  }

  create(result: RunScoreResult): void {
    audioManager.stopMusic();
    audioManager.playSfx('gameOver');
    this.transitionQueued = false;
    registerRestartOnResize(this, () => !this.transitionQueued);

    const layout = getViewportLayout(this);
    const runSummary = getRunSummary(this.registry);

    this.cameras.main.setBackgroundColor('#0a0308');
    this.parallax = new ParallaxBackground();
    this.parallax.create(this, runSummary.levelReached);
    summaryOrbit(this, runSummary.levelReached);

    // Red wash, edge vignette and rising embers behind the summary.
    const bounds = { x: layout.left, y: layout.top, width: layout.width, height: layout.height };
    this.add.rectangle(layout.centerX, layout.centerY, layout.width, layout.height, 0x0c0208, 0.56).setDepth(0);
    addEdgeVignette(this, bounds, 0x7a0f1c, 0.62);
    addDriftingMotes(this, bounds, [0xff5a55, 0xff8a4a, 0xffc36e], 1);

    const cause = getDeathCauseText(runSummary.deathCause);
    const state = getPlayerState(this.registry);
    const { voyage } = state;
    const { best, isNewBest } = result;
    const nextGoal = best > 0 ? `NEXT RUN: BEAT ${best}` : `NEXT RUN: CLEAR LEVEL ${runSummary.levelReached}`;

    const activate = async (action: TerminalAction) => {
      if (this.transitionQueued) return;
      this.transitionQueued = true;
      audioManager.resumeFromUserGesture();
      audioManager.playUi();
      retry.disabled = menu.disabled = true;
      // RETRY replays the run that was just lost: same waves, same sky (classic for a pre-seed save).
      if (action === 'menu') return this.scene.start('Menu');
      const hull = state.hull ?? 'vanguard';
      const ready = voyage
        ? await startExpedition(this, voyage.mode, voyage.seed, hull)
        : await startFreshRun(this, state.runSeed, hull);
      if (ready === false) this.transitionQueued = retry.disabled = menu.disabled = false;
    };
    const retry = h('button', { type: 'button', className: 'ui-btn ui-btn--primary' }, 'RETRY');
    const menu = h('button', { type: 'button', className: 'ui-btn' }, 'MENU');
    retry.addEventListener('click', () => activate('retry'));
    menu.addEventListener('click', () => activate('menu'));

    const score = statCell('SCORE', formatScore(runSummary.finalScore), '255 210 122', bestScoreNote(best, isNewBest));
    const sector = statCell(
      'SECTOR REACHED',
      String(runSummary.levelReached).padStart(2, '0'),
      '255 117 111',
      getLevelConfig(runSummary.levelReached).name.toUpperCase()
    );
    countUp(score.value, runSummary.finalScore, 350);

    const hint = h('p', { className: 'summary__hint', 'aria-hidden': 'true' }, 'ENTER / R  RETRY     ESC / M  MENU');
    // Keep the row's space even when there are no shortcuts to show.
    if (shouldShowTouchHints(isTouchMobileDevice())) hint.style.visibility = 'hidden';

    const layer = mountUiLayer();
    layer.append(
      h(
        'section',
        { className: 'summary summary--defeat', 'aria-label': 'Game over' },
        h(
          'p',
          { className: 'summary__eyebrow' },
          voyage
            ? modeNames[voyage.mode] +
                ' · ' +
                (voyage.mode === 'plus' ? 'Sector ' + runSummary.levelReached : 'Leg ' + voyage.leg)
            : 'RUN TERMINATED'
        ),
        h('h1', { className: 'ui-title summary__title' }, 'GAME OVER'),
        h('p', { className: 'summary__line' }, cause),
        h('div', { className: 'summary__cells' }, score.element, sector.element),
        h('p', { className: 'summary__line summary__goal' }, nextGoal),
        h('div', { className: 'summary__actions' }, retry, menu),
        hint,
        liveRegion(
          `Final score ${runSummary.finalScore}. Reached level ${runSummary.levelReached}. ${cause && `${cause}. `}${nextGoal}.`
        )
      )
    );

    navigate(layer);
    retry.focus({ preventScroll: true });
    const handleKeyDown = (event: KeyboardEvent): void => {
      const action = shortcutFor(event);
      if (!action) return;
      event.preventDefault();
      activate(action);
    };
    window.addEventListener('keydown', handleKeyDown);

    const cleanup = (): void => {
      this.transitionQueued = true;
      window.removeEventListener('keydown', handleKeyDown);
      layer.remove();
      this.parallax.destroy();
      this.events.off(Phaser.Scenes.Events.SHUTDOWN, cleanup);
      this.events.off(Phaser.Scenes.Events.DESTROY, cleanup);
    };
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);
    this.events.once(Phaser.Scenes.Events.DESTROY, cleanup);
  }

  update(_time: number, delta: number): void {
    this.parallax?.update(delta * 0.45);
  }
}
