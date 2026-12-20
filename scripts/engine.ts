import Phaser from 'phaser';

// Share one CommonJS wrapper and the immutable Arcade bindings across scene chunks.
export default Phaser;
export const { Clamp, Linear, Between, FloatBetween, DegToRad } = Phaser.Math;
export const { SHUTDOWN, DESTROY, UPDATE, PRE_RENDER } = Phaser.Scenes.Events;
export const { ADD, NORMAL } = Phaser.BlendModes;
export const { MULTIPLY, FILL } = Phaser.TintModes;
export const { RESIZE } = Phaser.Scale.Events;
