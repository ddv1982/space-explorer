import Phaser from 'phaser';
import { EnemyBase } from '@/entities/enemies/EnemyBase';
import { HazardBeam } from '@/entities/HazardBeam';
import type { Player } from '@/entities/Player';
import { getCombatBounds, getViewportLayout } from '@/utils/layout';
import { flightInset } from '@/utils/flightFrame';

// A switch between monitors can leave an entire wave outside the new lane.
// Move live bodies, including warning beams with disabled collisions, without respawning them.
function reframeBodies(scene: Phaser.Scene, scaleX: number, scaleY: number) {
  if (scaleX === 1 && scaleY === 1) return;
  for (const body of scene.physics.world.bodies) {
    const sprite = body.gameObject;
    if (!(sprite instanceof Phaser.Physics.Arcade.Sprite) || !sprite.active) continue;
    if (sprite instanceof EnemyBase) sprite.reframe(scaleX, scaleY);
    sprite.setPosition(sprite.x * scaleX, sprite.y * scaleY);
    if (sprite instanceof HazardBeam) sprite.reframe(scaleX, scaleY);
    body.updateFromGameObject();
  }
}

export function syncSceneViewport(scene: Phaser.Scene, player?: Player) {
  const viewport = getViewportLayout(scene);
  const field = getCombatBounds(scene);
  const inset = flightInset(viewport);
  const previous = scene.physics.world.bounds;
  const scaleX = previous.width > 0 ? field.width / previous.width : 1;
  const scaleY = previous.height > 0 ? field.height / previous.height : 1;
  if (player) {
    reframeBodies(scene, scaleX, scaleY);
    clampPlayerToViewport(scene, player);
  }
  // World x=0 stays at the left of the fight. A single camera sees scenery on both sides.
  scene.cameras.main
    .setViewport(0, 0, viewport.width, viewport.height)
    .setBounds(-inset, 0, viewport.width, viewport.height)
    .setScroll(-inset, 0);
  scene.physics.world.setBounds(0, 0, field.width, field.height);
  scene.game.canvas.parentElement?.style.setProperty('--flight-inset', inset + 'px');
  return { ...viewport, inset, scaleX, scaleY };
}

function clampPlayerToViewport(scene: Phaser.Scene, player: Player): void {
  if (!player.body) return;
  const viewport = getCombatBounds(scene);
  const halfWidth = player.displayWidth / 2;
  const halfHeight = player.displayHeight / 2;
  player.setPosition(
    Phaser.Math.Clamp(player.x, viewport.left + halfWidth, viewport.right - halfWidth),
    Phaser.Math.Clamp(player.y, viewport.top + halfHeight, viewport.bottom - halfHeight)
  );
  (player.body as Phaser.Physics.Arcade.Body).updateFromGameObject();
}
