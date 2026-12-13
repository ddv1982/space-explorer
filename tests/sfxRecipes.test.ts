import { describe, expect, test } from 'bun:test';

import { SFX, type SfxDefinition } from '../src/systems/audio/sfx/recipes';
import { getSfxSeconds, renderSfx } from '../src/systems/audio/sfx/render';

const SAMPLE_RATE = 44100;
const mainShots = ['playerShot', 'lanceShot', 'scatterShot', 'seekersShot'] as const;
const definitions = Object.entries(SFX) as Array<[string, SfxDefinition]>;

function rms(samples: Float32Array, from: number, to: number): number {
  let sum = 0;
  for (let i = from; i < to; i++) sum += samples[i] * samples[i];
  return Math.sqrt(sum / Math.max(1, to - from));
}

describe('sound effect recipes', () => {
  test.each(definitions)('%s renders audible, finite, unclipped audio that ends in silence', (_id, definition) => {
    const samples = renderSfx(definition.layers, { sampleRate: SAMPLE_RATE, seed: 7 });
    let peak = 0;
    let finite = true;
    for (const sample of samples) {
      finite &&= Number.isFinite(sample);
      peak = Math.max(peak, Math.abs(sample));
    }

    expect(finite).toBe(true);
    expect(samples.length).toBe(Math.ceil(getSfxSeconds(definition.layers) * SAMPLE_RATE));
    expect(peak).toBeGreaterThan(0.2);
    expect(peak).toBeLessThanOrEqual(0.98 + 1e-6);
    // No click at the cut: the last millisecond is far below the body of the sound.
    const tail = Math.floor(SAMPLE_RATE / 1000);
    expect(rms(samples, samples.length - tail, samples.length)).toBeLessThan(0.02);
    expect(definition.gain * peak).toBeLessThanOrEqual(0.75);
  });

  test('a sound renders identically for one seed and differently across seeds and pitches', () => {
    const { layers } = SFX.explosionSmall;
    const first = renderSfx(layers, { sampleRate: SAMPLE_RATE, seed: 1 });
    expect(renderSfx(layers, { sampleRate: SAMPLE_RATE, seed: 1 })).toEqual(first);
    expect(renderSfx(layers, { sampleRate: SAMPLE_RATE, seed: 2 })).not.toEqual(first);
    expect(renderSfx(layers, { sampleRate: SAMPLE_RATE, seed: 1, pitchScale: 1.1 })).not.toEqual(first);
  });

  test('explosions and player volleys keep their high-frequency energy low', () => {
    for (const id of [...mainShots, 'explosionSmall', 'explosionLarge', 'explosionBoss'] as const) {
      const samples = renderSfx(SFX[id].layers, { sampleRate: SAMPLE_RATE, seed: 7 });
      const coefficient = 1 - Math.exp((-2 * Math.PI * 2000) / SAMPLE_RATE);
      let lowpassed = 0;
      let total = 0;
      let high = 0;
      for (const sample of samples) {
        lowpassed += coefficient * (sample - lowpassed);
        total += sample * sample;
        high += (sample - lowpassed) * (sample - lowpassed);
      }
      expect(high / total).toBeLessThan(0.15);
    }
  });

  test('player shots are softer than the rival and fade before the next rapid-fire volley', () => {
    const rival = renderSfx(SFX.enemyShot.layers, { sampleRate: SAMPLE_RATE, seed: 7 });
    const first10ms = Math.round(0.01 * SAMPLE_RATE);
    const rivalAttack = rms(rival, 0, first10ms) * SFX.enemyShot.gain;
    for (const id of mainShots) {
      const shot = SFX[id];
      const samples = renderSfx(shot.layers, { sampleRate: SAMPLE_RATE, seed: 7 });
      const attack = rms(samples, 0, first10ms);
      expect(attack * shot.gain).toBeLessThan(rivalAttack);
      const next = Math.round(((shot.minIntervalMs ?? 0) * SAMPLE_RATE) / 1000);
      expect(rms(samples, next, samples.length)).toBeLessThan(attack * 0.1);
    }
  });

  test('frequent sounds are short, throttled and quieter than one-off events', () => {
    for (const id of [...mainShots, 'helperShot', 'picketShot', 'enemyShot', 'graze'] as const) {
      const definition: SfxDefinition = SFX[id];
      expect(getSfxSeconds(definition.layers)).toBeLessThan(0.2);
      expect(definition.minIntervalMs).toBeGreaterThan(0);
      expect(definition.gain).toBeLessThan(SFX.explosionSmall.gain);
    }
  });

  test('the gun-swap cue is short and quieter than the menu confirm it replaced', () => {
    expect(getSfxSeconds(SFX.gunSwap.layers)).toBeLessThan(0.3);
    expect(SFX.gunSwap.gain).toBeLessThan(SFX.uiConfirm.gain);
  });
});
