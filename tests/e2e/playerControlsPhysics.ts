import Phaser from 'phaser';
import { FLIGHT_CONFIG } from '../../src/config/flightConfig';
import { Player } from '../../src/entities/Player';
import { bindRenderMotion } from '../../src/systems/flight/renderMotion';
import { InputManager } from '../../src/systems/InputManager';

interface Measurement {
  updateHz: number;
  physicsHz: number;
  movingFrames: number;
  physicsMoves: number;
  cardinalSpeed: number;
  tapDistance: number;
  diagonalSpeed: number;
  cruiseMs: number;
  releaseDistance: number;
  releaseMs: number;
  reversalMs: number;
  bodyWidth: number;
  bodyHeight: number;
  fireX: number;
  fireY: number;
  muzzleX: number;
  muzzleY: number;
  rotation: number;
}

export function measurePlayerControls(): Promise<Measurement[]> {
  return new Promise((resolve, reject) => {
    class MeasurementScene extends Phaser.Scene {
      create(): void {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = 48;
          canvas.height = 64;
          this.textures.addCanvas('player-ship', canvas);
          const input = new InputManager();
          input.create(this);
          const right = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.RIGHT);
          const left = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.LEFT);
          const up = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.UP);
          this.physics.world.setBounds(-100_000, -100_000, 200_000, 200_000);
          const results: Measurement[] = [];
          for (const { updateHz, physicsHz } of [
            { updateHz: 60, physicsHz: 60 },
            { updateHz: 90, physicsHz: 60 },
            { updateHz: 120, physicsHz: 60 },
            { updateHz: 144, physicsHz: 60 },
            { updateHz: 120, physicsHz: 120 },
          ]) {
            const player = new Player(this, 0, 0);
            const body = player.body;
            if (!(body instanceof Phaser.Physics.Arcade.Body)) throw new Error('Missing dynamic body');
            // Round up to nanoseconds. A repeating interval rounded down can
            // otherwise end the one-second sample just short of a physics tick.
            const stepMs = Math.ceil(1e9 / updateHz) / 1e6;
            this.physics.world.setFPS(physicsHz);
            const unbind = bindRenderMotion(this);
            let lastX = player.x,
              movingFrames = 0,
              physicsMoves = 0;
            const step = (x: number, y = 0) => {
              right.isDown = x > 0;
              left.isDown = x < 0;
              up.isDown = y < 0;
              player.update(input, stepMs);
              const before = player.x;
              this.events.emit(Phaser.Scenes.Events.UPDATE, 0, stepMs);
              this.events.emit(Phaser.Scenes.Events.POST_UPDATE, 0, stepMs);
              const simulated = player.x;
              if (simulated !== before) physicsMoves++;
              this.events.emit(Phaser.Scenes.Events.PRE_RENDER);
              if (player.x > lastX) movingFrames++;
              lastX = player.x;
              this.events.emit(Phaser.Scenes.Events.RENDER);
              if (player.x !== simulated) throw Error('Camera pose leaked into the simulation');
            };
            const reset = () => {
              body.reset(0, 0);
              body.stop();
            };
            let cruiseMs = 0;
            for (let frame = 0; frame < updateHz; frame++) {
              step(1);
              if (!cruiseMs && body.velocity.x >= FLIGHT_CONFIG.maxSpeed - 1e-6) cruiseMs = (frame + 1) * stepMs;
            }
            const motion = { movingFrames, physicsMoves };
            const cardinalSpeed = body.velocity.length();
            const releaseStart = body.x;
            let releaseMs = 0;
            // Treat speeds below 1 px/s as rest.
            while (body.velocity.length() > 1 && releaseMs < 4000) {
              step(0);
              releaseMs += stepMs;
            }
            const releaseDistance = body.x - releaseStart;
            reset();
            for (let frame = 0; frame < updateHz * 3; frame++) step(1);
            let reversalMs = 0;
            while (body.velocity.x > -cardinalSpeed * 0.9 && reversalMs < 4000) {
              step(-1);
              reversalMs += stepMs;
            }
            reset();
            for (let frame = 0; frame < updateHz * 3; frame++) step(1, -1);
            const diagonalSpeed = body.velocity.length();
            const direction = player.getFireDirection();
            const muzzle = player.getMuzzlePosition(20);
            const rotation = player.rotation;
            const muzzleX = muzzle.x - player.x;
            const muzzleY = muzzle.y - player.y;
            reset();
            // Bring the body back to its logical offset after resetting a banked sprite.
            body.updateFromGameObject();
            const start = body.x;
            for (let frame = 0; frame < updateHz / 10; frame++) step(1);
            for (let frame = 0; frame < updateHz / 2; frame++) step(0);
            results.push({
              ...motion,
              cruiseMs,
              tapDistance: body.x - start,
              updateHz,
              physicsHz,
              cardinalSpeed,
              diagonalSpeed,
              releaseDistance,
              releaseMs,
              reversalMs,
              bodyWidth: body.width,
              bodyHeight: body.height,
              fireX: direction.x,
              fireY: direction.y,
              muzzleX,
              muzzleY,
              rotation,
            });
            unbind();
            player.destroy();
          }
          this.game.destroy(true);
          resolve(results);
        } catch (error) {
          this.game.destroy(true);
          reject(error);
        }
      }
    }
    new Phaser.Game({
      type: Phaser.WEBGL,
      width: 1280,
      height: 720,
      audio: { noAudio: true },
      banner: false,
      physics: { default: 'arcade', arcade: { gravity: { x: 0, y: 0 } } },
      scene: [MeasurementScene],
    });
  });
}
