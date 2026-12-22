import type Phaser from 'phaser';
import type { Rover } from '@/systems/exploration/rover';
import type { Light } from './light';
import { surfaceShaders } from '@/config/surfaceShaders';
import { mixColor } from '@/utils/colorUtils';

// Project the current atlas cell onto a short strip of the same road the
// wheels run on. No new texture, canvas readback or full-screen filter.
export function castShadow(scene: Phaser.Scene, rover: Rover, body: Phaser.GameObjects.Image) {
  const cast = scene.add
    .shader(
      {
        name: 'VehicleShadow',
        fragmentSource: surfaceShaders.shadow,
        // Warm the program on a one-pixel quad during descent. Negative reach discards every fragment.
        initialUniforms: { uHull: 0, uReach: [-1, 0] },
      },
      0.5,
      0.5,
      1,
      1,
      [body.texture.key]
    )
    .setDepth(2.9);
  let first = true;
  const cell = [0, 0, 0, 0],
    pose = [0, 0, 0, 0],
    sun = [0, 0, 0, 0],
    west = [0, 0, 0, 0],
    east = [0, 0, 0, 0];
  const wheels = !rover.spec.lift;
  const water = rover.world.vehicle === 'Skimming';
  const tint = mixColor(0x020515, rover.world.rock, water ? 0.38 : 0.21);
  cast.setUniform('uInk', [(tint >> 16) / 255, ((tint >> 8) & 255) / 255, (tint & 255) / 255]);
  const reach = [0, 0];
  let previous = NaN,
    bridge = false;
  return (
    base: number,
    z: number,
    light: Light,
    at: number,
    rise: number,
    altitude: number,
    ceiling = 0,
    deep = false
  ) => {
    // Water already carries a mirror image. Leave only soft contact at
    // the waterline instead of painting a second hull over the reflection.
    const strength = body.alpha * (1 - 4 * ceiling * (1 - ceiling)) * (water ? 0.34 : 1);
    const visible = strength > 0.01 && body.x > -220 * z && body.x < scene.scale.width + 220 * z;
    cast.setVisible(first || visible);
    first = false;
    if (!visible) return;
    const frame = body.frame;
    cell[0] = frame.cutX / frame.source.width;
    cell[1] = 1 - (frame.cutY + frame.cutHeight) / frame.source.height;
    cell[2] = frame.cutWidth / frame.source.width;
    cell[3] = frame.cutHeight / frame.source.height;
    pose[0] = (body.displayWidth / z) * (body.flipX ? -1 : 1);
    pose[1] = body.displayHeight / z;
    pose[2] = body.originY;
    pose[3] = body.rotation;
    const clearance = Math.max(0, altitude);
    const slope = (0.5 - light.sun) * 2.1;
    const centre = at + clearance * slope;
    const floor = rover.surface(centre);
    if (centre !== previous || bridge !== rover.bridge || rover.movingDeck || rover.wonder.wave[1]) {
      for (let i = 0; i < 4; i++) {
        west[i] = floor - rover.surface(centre - (i + 1) * 32);
        east[i] = floor - rover.surface(centre + (i + 1) * 32);
      }
      previous = centre;
      bridge = rover.bridge;
    }
    sun[0] = slope;
    sun[1] = clearance;
    sun[2] = strength * (0.26 + 0.55 * light.day * light.shade);
    sun[3] = rise;
    const inverted = ceiling > 0.5;
    // The road is seen from above only on the 3D ground. A deck, open water and a ceiling start at the wheels.
    reach[0] = rover.bridge ? 10 : water ? 16 : 32;
    reach[1] = deep && !rover.bridge && !water && !inverted ? 20 : 0;
    const y = base - floor * z + 24 * z;
    cast
      .setScale(256 * z, (inverted ? -1 : 1) * 176 * z)
      .setPosition(body.x + clearance * slope * z, inverted ? scene.scale.height - y : y)
      .setUniform('uCell', cell)
      .setUniform('uPose', pose)
      .setUniform('uSun', sun)
      .setUniform('uWest', west)
      .setUniform('uEast', east)
      .setUniform('uWheels', Number(wheels))
      .setUniform('uReach', reach);
  };
}
