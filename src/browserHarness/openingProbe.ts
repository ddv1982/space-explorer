import { combatWidth } from '@/utils/flightFrame';
import type Phaser from 'phaser';
import { GAME_SCENE_EVENTS } from '@/systems/GameSceneEvents';
import { getAvailableCredits, getPlayerState } from '@/systems/PlayerState';
import { surveysFound } from '@/config/expedition';
import { gameSession } from './gameSession';

export type Pilot = 'idle' | 'fire' | 'sweep' | 'escort' | 'dodge';

// Simulate one disposable development page. Never install a recorder in a player session.
export function simulateOpening(game: Phaser.Game, pilot: Pilot) {
  const s = gameSession(game.scene.getScene('Game'));
  if (!s || s.levelManager.currentLevel !== 1) throw new Error('Expected the opening sector');
  const { player, scene, inputManager: keys, scoreManager, levelManager, flow, enemyPool } = s;
  game.loop.sleep();
  const clock = game.loop;
  const dt = 1000 / 60;
  let x = 0,
    y = 0,
    hits = 0,
    deaths = 0,
    kills = 0,
    contacts = 0,
    contactPoints = 0,
    attempts = 0;
  let following = false;
  const start = flow.getRemainingLives();
  const damage: Record<string, number> = {};
  const hit = ({ source }: { source: string }) => {
    damage[source] = (damage[source] ?? 0) + 1;
    hits++;
  };
  scene.events.on(GAME_SCENE_EVENTS.playerHit, hit);
  scene.events.on(GAME_SCENE_EVENTS.playerDeath, (event: { source: string }) => {
    hit(event);
    deaths++;
  });
  // The defeat callback precedes both the proximity award and the scene's kill handler.
  const defeat = enemyPool.onDefeat!;
  let before: number | undefined;
  enemyPool.onDefeat = (enemy, cause) => {
    if (cause === 'contact') before = scoreManager.getScore();
    defeat(enemy, cause);
  };
  scene.events.on(GAME_SCENE_EVENTS.enemyDeath, () => {
    if (before === undefined) kills++;
    else {
      contacts++;
      contactPoints += scoreManager.getScore() - before;
      before = undefined;
    }
  });
  keys.isLeft = () => x < 0;
  keys.isRight = () => x > 0;
  keys.isUp = () => y < 0;
  keys.isDown = () => y > 0;
  keys.isFiring = () => pilot !== 'idle';
  const steer = (offset: number, speed: number) => {
    const error = offset - (speed * Math.abs(speed)) / (2 * player.hull.flight.acceleration);
    return Math.abs(error) < 8 ? 0 : Math.sign(error);
  };
  for (let n = 0; n < 6600 && !levelManager.isComplete() && flow.getRemainingLives() > 0; n++) {
    if (pilot === 'sweep') x = n % 150 < 16 ? [-1, 1, 1, -1][Math.floor(n / 150) % 4] : 0;
    if (pilot === 'escort' && n % 5 === 0) {
      const transport = scene.children.getByName('escort-transport') as Phaser.GameObjects.Image | null;
      const vessel = transport?.visible ? transport : null;
      if (vessel && !following) attempts++;
      following = !!vessel;
      x = steer((vessel?.x ?? combatWidth(scene.scale) / 2) - player.x, player.body!.velocity.x);
      y = steer((vessel?.y ?? scene.scale.height - 80) - player.y, player.body!.velocity.y);
    }
    if (pilot === 'dodge' && n % 10 === 0) {
      const threat = (enemyPool.getEnemyBulletGroup().getChildren() as Phaser.Physics.Arcade.Sprite[]).some(
        (b) => b.active && b.y < player.y && player.y - b.y < 190 && Math.abs(b.x - player.x) < 44
      );
      x = threat ? (player.x < combatWidth(scene.scale) / 2 ? 1 : -1) : 0;
    }
    clock.now += dt;
    clock.rawDelta = dt;
    game.headlessStep(clock.now, dt);
  }
  if (!levelManager.isComplete() && flow.getRemainingLives()) throw new Error('Simulation did not finish');
  const state = getPlayerState(scene.registry);
  const score = scoreManager.getScore();
  return {
    pilot,
    seed: state.runSeed,
    route: s.parallax.sky.pathIndex,
    clear: levelManager.isComplete(),
    score,
    credits: getAvailableCredits({ ...state, score }),
    kills,
    contacts,
    contactPoints,
    hits,
    damage,
    deaths,
    lives: start - deaths,
    sites: surveysFound(state.surveys ?? 0),
    attempts,
    rescue: !!state.rescues,
  };
}
