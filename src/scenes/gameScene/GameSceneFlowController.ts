import type { PlayerStateRegistry } from '@/systems/PlayerState';
import type { DamageSource } from '@/systems/PlayerDamage';
import { audioManager } from '@/systems/AudioManager';
import { getShipHull } from '@/config/shipHulls';
import { getPlayerState, MAX_CURRENT_SHIELDS, updatePlayerState, setRunSummary } from '@/systems/PlayerState';
import type { Player } from '@/entities/Player';
import type { CollisionManager } from '@/systems/CollisionManager';
import type { LevelManager } from '@/systems/LevelManager';
import type { ScoreManager } from '@/systems/ScoreManager';
import { RespawnFrameProbe } from './respawnFrameProbe';

type TerminalTransition = 'player-death' | 'level-complete';

const PLAYER_RESPAWN_DELAY_MS = 1000;
const PLAYER_RESPAWN_FREEZE_DELAY_MS = 240;
const PLAYER_RESPAWN_INVULNERABILITY_MS = 2000;

interface Timer {
  remove(dispatch?: boolean): void;
}
type CollisionFlow = Pick<
  CollisionManager,
  'clearPlayerHazards' | 'setTerminalTransitionActive' | 'setRespawnInProgress'
>;
export interface GameSceneFlowContext {
  scene: { time: { now: number; delayedCall(delay: number, callback: () => void): Timer } };
  registry: PlayerStateRegistry;
  player: Pick<Player, 'isAlive' | 'hp' | 'maxHp' | 'shields' | 'prepareForRespawn' | 'spawn'>;
  collisionManager: CollisionFlow;
  levelManager: Pick<LevelManager, 'currentLevel'>;
  scoreManager: Pick<ScoreManager, 'getScore'>;
  leaveSector: (complete: () => void) => void;
  stopPlayerMotion: () => void;
  runBestEffort: (effect: () => void) => void;
  startScene: (key: string) => void;
  pauseScene: () => void;
  resumeScene: () => void;
  getPlayerRespawnPosition: () => { x: number; y: number };
}

type PlayerDeathFlowOutcomeStatus = 'respawn-started' | 'game-over-started' | 'ignored-terminal-active';

export interface PlayerDeathFlowOutcome {
  status: PlayerDeathFlowOutcomeStatus;
  levelCompleteQueued: boolean;
  remainingLives: number;
}

export class GameSceneFlowController {
  private gameOverTransition: Timer | null = null;
  private gameOverWatchdog: ReturnType<typeof setTimeout> | null = null;
  private gameOverSceneStarted = false;
  private pendingLevelCompleteTransition: Timer | null = null;
  private pendingRespawn: Timer | null = null;
  private pendingRespawnFreeze: Timer | null = null;
  private transition: TerminalTransition | null = null;
  private levelCompleteQueued = false;
  private remainingLives = 0;
  private respawnInProgress = false;
  private respawnScenePaused = false;
  private readonly respawnFrameProbe = new RespawnFrameProbe();

  setRespawnFrameProbeEnabled(enabled: boolean): void {
    this.respawnFrameProbe.setEnabled(enabled);
  }

  sampleRespawnTransitionFrame(deltaMs: number): void {
    this.respawnFrameProbe.sampleFrame(deltaMs);
  }

  reset(remainingLives: number): void {
    this.clearPendingTransitions();
    this.resetFlowState(remainingLives);
  }

  shutdown(collisionManager: CollisionFlow): void {
    this.clearPendingTransitions();
    collisionManager.setRespawnInProgress(false);
    collisionManager.setTerminalTransitionActive(false);
    this.resetFlowState(0);
  }

  getRemainingLives(): number {
    return this.remainingLives;
  }

  isGameplayLocked(): boolean {
    return this.respawnInProgress || this.isTerminalTransitionActive();
  }

  /** True while the respawn flow holds physics paused; it resumes physics itself when done. */
  isRespawnScenePaused(): boolean {
    return this.respawnScenePaused;
  }

  isTerminalTransitionActive(): boolean {
    return this.transition !== null;
  }

  isPlayerDeathTransitionActive(): boolean {
    return this.transition === 'player-death';
  }

  handlePlayerDeath(context: GameSceneFlowContext, source: DamageSource): PlayerDeathFlowOutcome {
    if (this.isGameplayLocked()) {
      return this.createPlayerDeathOutcome('ignored-terminal-active');
    }

    if (this.remainingLives > 1) {
      this.remainingLives -= 1;
      updatePlayerState(context.registry, { remainingLives: this.remainingLives });
      this.beginRespawnTransition(context);
      return this.createPlayerDeathOutcome('respawn-started');
    }

    this.clearLevelCompleteIntent();

    this.beginTerminalTransition(context, 'player-death');

    this.remainingLives = 0;

    const finalScore = context.scoreManager.getScore();
    const level = context.levelManager.currentLevel;

    this.scheduleGameOverTransition(context);
    this.persistGameOverState(context, finalScore, level, source);
    return this.createPlayerDeathOutcome('game-over-started');
  }

  queueLevelComplete(context: GameSceneFlowContext): void {
    if (this.isTerminalTransitionActive()) {
      return;
    }

    this.levelCompleteQueued = true;
    this.requestLevelCompleteFlush(context);
  }

  private scheduleGameOverTransition(context: GameSceneFlowContext): void {
    this.clearGameOverTransitionTimers();

    this.gameOverTransition = context.scene.time.delayedCall(1500, () => {
      this.completePlayerDeathTransition(context);
    });

    this.gameOverWatchdog = setTimeout(() => {
      this.completePlayerDeathTransition(context);
    }, 2000);
  }

  private completePlayerDeathTransition(context: GameSceneFlowContext): void {
    if (this.gameOverSceneStarted || this.transition !== 'player-death') {
      return;
    }

    this.gameOverSceneStarted = true;
    this.clearGameOverTransitionTimers();
    const finalScore = context.scoreManager.getScore();
    context.runBestEffort(() => updatePlayerState(context.registry, { score: finalScore }));
    context.runBestEffort(() => setRunSummary(context.registry, { finalScore }));
    context.startScene('GameOver');
  }

  private clearGameOverTransitionTimers(): void {
    if (this.gameOverTransition) {
      this.gameOverTransition.remove(false);
      this.gameOverTransition = null;
    }

    if (this.gameOverWatchdog !== null) {
      clearTimeout(this.gameOverWatchdog);
      this.gameOverWatchdog = null;
    }
  }

  private clearPendingLevelCompleteTransition(): void {
    if (this.pendingLevelCompleteTransition) {
      this.pendingLevelCompleteTransition.remove(false);
      this.pendingLevelCompleteTransition = null;
    }
  }

  private clearLevelCompleteIntent(): void {
    this.levelCompleteQueued = false;
    this.clearPendingLevelCompleteTransition();
  }

  private requestLevelCompleteFlush(context: GameSceneFlowContext): void {
    if (this.pendingLevelCompleteTransition || !this.levelCompleteQueued) {
      return;
    }

    this.pendingLevelCompleteTransition = context.scene.time.delayedCall(0, () => {
      this.pendingLevelCompleteTransition = null;
      this.tryFlushQueuedLevelCompleteTransition(context);
    });
  }

  private tryFlushQueuedLevelCompleteTransition(context: GameSceneFlowContext): void {
    if (!this.canFlushLevelCompleteTransition(context)) {
      return;
    }

    this.levelCompleteQueued = false;

    this.beginTerminalTransition(context, 'level-complete');

    this.persistLevelCompleteState(context);
    context.leaveSector(() => context.startScene('Passage'));
  }

  private scheduleRespawn(context: GameSceneFlowContext): void {
    this.clearPendingRespawn();

    this.pendingRespawn = context.scene.time.delayedCall(PLAYER_RESPAWN_DELAY_MS, () => {
      this.completeRespawnTransition(context);
    });

    this.pendingRespawnFreeze = context.scene.time.delayedCall(PLAYER_RESPAWN_FREEZE_DELAY_MS, () => {
      this.pendingRespawnFreeze = null;
      this.pauseSceneForRespawn(context);
    });
  }

  private clearPendingRespawn(): void {
    if (this.pendingRespawn) {
      this.pendingRespawn.remove(false);
      this.pendingRespawn = null;
    }

    if (this.pendingRespawnFreeze) {
      this.pendingRespawnFreeze.remove(false);
      this.pendingRespawnFreeze = null;
    }
  }

  private clearPendingTransitions(): void {
    this.clearGameOverTransitionTimers();
    this.clearPendingLevelCompleteTransition();
    this.clearPendingRespawn();
  }

  private resetFlowState(remainingLives: number): void {
    this.gameOverSceneStarted = false;
    this.transition = null;
    this.clearLevelCompleteIntent();
    this.remainingLives = remainingLives;
    this.respawnInProgress = false;
    this.respawnScenePaused = false;
    this.respawnFrameProbe.abort();
  }

  private persistGameOverState(
    context: GameSceneFlowContext,
    finalScore: number,
    level: number,
    deathCause: DamageSource
  ): void {
    context.runBestEffort(() => audioManager.stopMusic());
    context.runBestEffort(() => updatePlayerState(context.registry, { remainingLives: 0, score: finalScore }));
    context.runBestEffort(() => setRunSummary(context.registry, { finalScore, levelReached: level, deathCause }));
  }

  private canFlushLevelCompleteTransition(context: GameSceneFlowContext): boolean {
    return this.levelCompleteQueued && context.player.isAlive && !this.isGameplayLocked();
  }

  private persistLevelCompleteState(context: GameSceneFlowContext): void {
    const finalScore = context.scoreManager.getScore();
    updatePlayerState(context.registry, {
      score: finalScore,
      currentHp: context.player.hp,
      currentShields: context.player.shields,
      remainingLives: this.remainingLives,
    });
    setRunSummary(context.registry, { finalScore });
  }

  private beginRespawnTransition(context: GameSceneFlowContext): void {
    if (this.isGameplayLocked()) {
      return;
    }

    this.respawnInProgress = true;
    this.respawnFrameProbe.begin(context.scene.time.now);
    this.clearPendingLevelCompleteTransition();
    context.stopPlayerMotion();
    context.collisionManager.setRespawnInProgress(true);
    context.collisionManager.clearPlayerHazards();
    this.scheduleRespawn(context);
  }

  private pauseSceneForRespawn(context: GameSceneFlowContext): void {
    if (!this.respawnInProgress || this.respawnScenePaused) {
      return;
    }

    context.collisionManager.clearPlayerHazards();
    context.player.prepareForRespawn();
    this.respawnScenePaused = true;
    context.pauseScene();
  }

  private resumeSceneAfterRespawnPause(context: GameSceneFlowContext): void {
    if (!this.respawnScenePaused) {
      return;
    }

    this.respawnScenePaused = false;
    context.resumeScene();
  }

  private completeRespawnTransition(context: GameSceneFlowContext): void {
    if (!this.respawnInProgress) {
      return;
    }

    this.clearPendingRespawn();
    this.resumeSceneAfterRespawnPause(context);

    if (this.isTerminalTransitionActive()) {
      this.cancelRespawnTransition(context);
      return;
    }

    if (context.player.isAlive) {
      this.cancelRespawnTransition(context);
      this.requestLevelCompleteFlush(context);
      return;
    }

    this.respawnPlayer(context);
    this.finishRespawnTransition(context, 'respawned');
    this.requestLevelCompleteFlush(context);
  }

  private cancelRespawnTransition(context: GameSceneFlowContext): void {
    this.finishRespawnTransition(context, 'cancelled');
  }

  private respawnPlayer(context: GameSceneFlowContext): void {
    context.collisionManager.clearPlayerHazards();
    const respawnPosition = context.getPlayerRespawnPosition();
    const playerState = getPlayerState(context.registry);
    context.player.spawn(respawnPosition.x, respawnPosition.y, {
      hp: context.player.maxHp,
      // Purchased shields and any intrinsic hull shield recharge with every new ship.
      shields: Math.min(
        MAX_CURRENT_SHIELDS,
        playerState.upgrades.shield + getShipHull(playerState.hull).startingShields
      ),
      invulnerabilityDuration: PLAYER_RESPAWN_INVULNERABILITY_MS,
    });
  }

  private finishRespawnTransition(context: GameSceneFlowContext, outcome: 'cancelled' | 'respawned'): void {
    this.respawnInProgress = false;
    context.collisionManager.setRespawnInProgress(false);
    this.respawnFrameProbe.finish(outcome, context.scene.time.now);
  }

  private beginTerminalTransition(context: GameSceneFlowContext, state: TerminalTransition): void {
    this.transition = state;
    context.stopPlayerMotion();
    context.collisionManager.setTerminalTransitionActive(true);
  }

  private createPlayerDeathOutcome(status: PlayerDeathFlowOutcomeStatus): PlayerDeathFlowOutcome {
    return {
      status,
      levelCompleteQueued: this.levelCompleteQueued,
      remainingLives: this.remainingLives,
    };
  }
}
