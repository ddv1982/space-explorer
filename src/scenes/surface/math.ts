import Phaser from 'phaser';

// Share the engine's interpolators across the surface renderers.
export const { Clamp, Linear, SmoothStep, Wrap } = Phaser.Math;
