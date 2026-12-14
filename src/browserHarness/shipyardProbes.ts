import Phaser from 'phaser';
import { shipyardFor } from '../config/shipyardSprites';
import { getLevelConfig } from '../config/LevelsConfig';
import { Boss } from '../entities/enemies/Boss';
import { Scout } from '../entities/enemies/Scout';
import { gameSession } from './gameSession';

export function createShipyardProbes(game: Phaser.Game) {
  return {
    getShipyardSnapshot: () => {
      const scene = game.scene.getScene('Game');
      const keys = new Set<string>(
        shipyardFor(gameSession(scene)?.levelManager.getLevelConfig().boss, gameSession(scene)?.player.hull.id).map(
          (asset) => asset.key
        )
      );
      const sprites = scene.children.list.filter(
        (child): child is Phaser.Physics.Arcade.Sprite =>
          child instanceof Phaser.Physics.Arcade.Sprite && keys.has(child.texture.key)
      );
      return {
        sprites: sprites.map((sprite) => {
          const body = sprite.body;
          return {
            key: sprite.texture.key,
            active: sprite.active,
            alive: 'isAlive' in sprite ? sprite.isAlive : sprite.active,
            phase: 'phase' in sprite && typeof sprite.phase === 'number' ? sprite.phase : null,
            width: sprite.width,
            height: sprite.height,
            displayWidth: sprite.displayWidth,
            displayHeight: sprite.displayHeight,
            scaleX: sprite.scaleX,
            scaleY: sprite.scaleY,
            sourceWidth: sprite.frame.cutWidth,
            sourceHeight: sprite.frame.cutHeight,
            resolution: sprite.frame.source.resolution,
            bodyWidth: body?.width,
            bodyHeight: body?.height,
            offsetX: body?.offset.x,
            offsetY: body?.offset.y,
          };
        }),
        textures: [...keys].map((key) => {
          const frame = game.textures.getFrame(key);
          return {
            key,
            exists: game.textures.exists(key),
            width: frame.cutWidth,
            height: frame.cutHeight,
            resolution: frame.source.resolution,
          };
        }),
      };
    },
    exerciseShipyardReuse: () => {
      const scene = game.scene.getScene('Game');
      const enemyPool = gameSession(scene)?.enemyPool;
      if (!enemyPool) throw new Error('Expected enemy pool');
      const scout = scene.children.list.find((child): child is Scout => child instanceof Scout);
      const boss = scene.children.list.find((child): child is Boss => child instanceof Boss && child.active);
      if (!scout || !boss) throw new Error('Stage the shipyard encounter before testing reuse');
      scout.despawn();
      const reused = enemyPool.spawnEnemy('scout', Number(game.scale.width) * 0.3, 180) === scout;
      boss.takeDamage(boss.maxHp * 0.55);
      return { reused, hp: boss.hp, maxHp: boss.maxHp };
    },
    stageShipyardEncounter: (boss = false): void => {
      const scene = game.scene.getScene('Game');
      const enemyPool = gameSession(scene)?.enemyPool;
      if (!enemyPool) {
        throw new Error('Shipyard evidence requires active gameplay');
      }
      const width = Number(game.scale.width);
      const height = Number(game.scale.height);
      if (boss) {
        const config = getLevelConfig(3).boss;
        if (!config) throw new Error('Pyre Herald configuration is missing');
        enemyPool.spawnBoss(width / 2, height * 0.24, config);
      } else {
        enemyPool.spawnEnemy('scout', width * 0.3, height * 0.25);
        enemyPool.spawnEnemy('fighter', width * 0.65, height * 0.2);
        enemyPool.spawnEnemy('bomber', width * 0.5, height * 0.3);
      }
    },
  };
}
