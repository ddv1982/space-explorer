import Phaser from 'phaser';
import { EnemyBase } from '@/entities/enemies/EnemyBase';
import { HazardBeam } from '@/entities/HazardBeam';
import { PowerUp } from '@/entities/PowerUp';
import type { Player } from '@/entities/Player';
import { getCombatBounds, getMovementBounds, getViewportLayout } from '@/utils/layout';
import { flightInset, hullScale, HULL_HALF_HEIGHT } from '@/utils/flightFrame';
import { fitFleet } from '@/utils/shipyardAssets';

// A switch between monitors can leave an entire wave outside the new lane.
// Move live bodies, including warning beams with disabled collisions, without respawning them.
function reframeBodies(scene: Phaser.Scene, player: Player, scaleX: number, scaleY: number) {
  const previous = (player.body as Phaser.Physics.Arcade.Body).customBoundsRectangle;
  const next = getMovementBounds(scene);
  const flightScale = next.width / previous.width;
  const offset = next.left - previous.left * flightScale;
  if (scaleX === 1 && scaleY === 1 && flightScale === 1) return;
  for (const body of scene.physics.world.bodies) {
    const sprite = body.gameObject;
    if (!(sprite instanceof Phaser.Physics.Arcade.Sprite) || !sprite.active) continue;
    if (sprite instanceof EnemyBase) sprite.reframe(scaleX, scaleY);
    // Formations and drops stay in the combat field. Ships' fire and hazards follow the pilot's limits.
    const inField = sprite instanceof EnemyBase || sprite instanceof PowerUp;
    sprite.setPosition(inField ? sprite.x * scaleX : sprite.x * flightScale + offset, sprite.y * scaleY);
    if (sprite instanceof HazardBeam) sprite.reframe(flightScale, scaleY);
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
    reframeBodies(scene, player, scaleX, scaleY);
    syncPlayerBounds(player);
  }
  // World x=0 stays at the left of the fight. A single camera sees scenery on both sides.
  scene.cameras.main
    .setViewport(0, 0, viewport.width, viewport.height)
    .setBounds(-inset, 0, viewport.width, viewport.height)
    .setScroll(-inset, 0);
  scene.physics.world.setBounds(0, 0, field.width, field.height);
  fitFleet(scene, hullScale(viewport));
  scene.game.canvas.parentElement?.style.setProperty('--flight-inset', inset + 'px');
  return { ...viewport, inset, scaleX, scaleY };
}

export function syncPlayerBounds(player: Player): void {
  const viewport = getMovementBounds(player.scene);
  const body = player.body as Phaser.Physics.Arcade.Body;
  // The collision body is intentionally smaller than the visible hull.
  const pad = HULL_HALF_HEIGHT - body.height / 2;
  body.setBoundsRectangle(
    new Phaser.Geom.Rectangle(viewport.left, viewport.top + pad, viewport.width, viewport.height - 2 * pad)
  );
  const halfWidth = player.displayWidth / 2;
  player.setPosition(
    Phaser.Math.Clamp(player.x, viewport.left + halfWidth, viewport.right - halfWidth),
    Phaser.Math.Clamp(player.y, viewport.top + HULL_HALF_HEIGHT, viewport.bottom - HULL_HALF_HEIGHT)
  );
  body.updateFromGameObject();
}
