import { mock } from 'bun:test';
import Phaser from 'phaser';

/** Minimal Phaser host for real Arcade entity constructors and lifecycle methods. */
export function arcadeScene() {
  const scene = new Phaser.Scene();
  const emit = mock();
  const world = { isPaused: false };
  Object.assign(scene, {
    events: { emit },
    scale: { width: 800, height: 600, getViewPort: () => ({ x: 0, y: 0, width: 800, height: 600 }) },
    children: { list: [] },
    cameras: { main: { shake: mock() } },
    textures: { exists: () => true },
    time: { delayedCall: mock() },
    tweens: { killTweensOf: mock() },
    add: {
      existing(ship: Phaser.Physics.Arcade.Sprite) {
        Object.assign(ship, {
          scene,
          texture: { frameTotal: 1 },
          frame: { name: '4' },
          setFrame: mock(),
          setMaxVelocity: mock(),
          setCollideWorldBounds: mock(),
          setOrigin: mock(),
          setAngle: mock(),
          setAcceleration: mock(),
          rotation: 0,
          setTexture: mock(),
          setDepth: mock(),
          setVelocityX: mock(),
          setVelocityY: mock(),
          setAlpha: mock(),
          setVisible: mock(),
          setScale(scale: number) {
            ship.scaleX = scale;
          },
          setTint: mock(),
          setTintMode: mock(),
          clearTint: mock(),
          setVelocity: mock((x: number, y: number) => {
            ship.body!.velocity.x = x;
            ship.body!.velocity.y = y;
          }),
          destroy: mock(),
          setActive(active: boolean) {
            ship.active = active;
          },
          setRotation(rotation: number) {
            ship.rotation = rotation;
          },
          setPosition(x: number, y: number) {
            ship.x = x;
            ship.y = y;
          },
          disableBody() {
            ship.active = false;
          },
          enableBody(_reset: boolean, x: number, y: number) {
            ship.active = true;
            ship.setPosition(x, y);
          },
        });
      },
    },
    physics: {
      world,
      add: {
        existing(ship: Phaser.Physics.Arcade.Sprite) {
          Object.assign(ship, {
            body: {
              velocity: { x: 0, y: 0 },
              setMaxSpeed: mock(),
              reset: mock(),
              stop() {
                ship.body!.velocity.x = ship.body!.velocity.y = 0;
              },
              setSize: mock(),
              setCircle: mock(),
              setAllowGravity: mock(),
              setImmovable: mock(),
              updateFromGameObject: mock(),
            },
          });
        },
      },
    },
  });
  return { scene, emit, world };
}
