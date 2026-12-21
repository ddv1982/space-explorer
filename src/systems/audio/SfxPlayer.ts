import type { AudioContextManager } from './AudioContextManager';
import { seedHash } from '../../utils/seededRandom';
import { SFX, type SfxDefinition, type SfxId } from './sfx/recipes';
import { renderLayers } from './sfx/render';

interface SfxState {
  variants: AudioBuffer[];
  render: Generator<void>;
  activeVoices: number;
  lastPlayedAt: number;
  nextVariant: number;
}

function* renderVariants(ctx: AudioContext, id: SfxId, variants: AudioBuffer[]) {
  const { layers, jitter, variants: count } = SFX[id];
  const seed = seedHash(id);
  for (let index = 0; index < count; index++) {
    // Variants spread evenly across the jitter range, so neighbours are audibly different.
    const spread = count > 1 ? (index / (count - 1)) * 2 - 1 : 0;
    const samples = yield* renderLayers(layers, {
      sampleRate: ctx.sampleRate,
      seed: seed + index * 7919,
      pitchScale: Math.pow(2, (spread * jitter) / 12),
    });
    const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
    buffer.getChannelData(0).set(samples);
    variants.push(buffer);
    yield;
  }
}

/** Renders each sound's variants once, then plays them back as cheap buffer voices. */
export class SfxPlayer {
  private readonly states = new Map<SfxId, SfxState>();
  private renderedFor: AudioContext | null = null;
  private prewarmedFor: AudioContext | null = null;

  constructor(private readonly contextManager: AudioContextManager) {}

  /** A whole fanfare can block a frame. Check the time between layers instead. */
  prewarm(): void {
    const ctx = this.contextManager.getCtx();
    if (!ctx || this.prewarmedFor === ctx) return;
    this.prewarmedFor = ctx;

    const pending = Object.keys(SFX) as SfxId[];
    const renderNext = (): void => {
      const id = pending[0];
      if (!id || this.contextManager.getCtx() !== ctx) return;
      const { render } = this.getState(ctx, id);
      const deadline = performance.now() + 2;
      do {
        if (render.next().done) {
          pending.shift();
          break;
        }
      } while (performance.now() < deadline);
      setTimeout(renderNext, 0);
    };
    setTimeout(renderNext, 0);
  }

  /** `pan` runs from -1 (left edge) to 1 (right edge). */
  play(id: SfxId, pan = 0): void {
    if (!this.contextManager.ensureContext()) return;
    const ctx = this.contextManager.getCtx();
    const bus = this.contextManager.getSfxBus();
    if (!ctx || !bus) return;

    const definition: SfxDefinition = SFX[id];
    const state = this.getState(ctx, id);
    const now = ctx.currentTime;
    if (state.activeVoices >= definition.maxVoices) return;
    if (definition.minIntervalMs && now - state.lastPlayedAt < definition.minIntervalMs / 1000) return;

    // An early cue finishes just its own take, resuming the same mix as the timer.
    while (!state.variants[state.nextVariant]) {
      if (state.render.next().done) return;
    }
    const source = ctx.createBufferSource();
    source.buffer = state.variants[state.nextVariant];
    state.nextVariant = (state.nextVariant + 1) % definition.variants;

    const gain = ctx.createGain();
    gain.gain.value = definition.gain;
    source.connect(gain);

    let output: AudioNode = gain;
    if (pan !== 0 && typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.min(1, Math.max(-1, pan));
      gain.connect(panner);
      output = panner;
    }
    output.connect(bus);

    state.activeVoices += 1;
    state.lastPlayedAt = now;
    source.onended = () => {
      state.activeVoices -= 1;
      output.disconnect();
    };
    source.start(now);

    if (definition.duck) {
      this.contextManager.duckMusic(definition.duck.depth, definition.duck.seconds);
    }
  }

  private getState(ctx: AudioContext, id: SfxId): SfxState {
    if (this.renderedFor !== ctx) {
      this.states.clear();
      this.renderedFor = ctx;
    }

    let state = this.states.get(id);
    if (!state) {
      const variants: AudioBuffer[] = [];
      state = {
        variants,
        render: renderVariants(ctx, id, variants),
        activeVoices: 0,
        lastPlayedAt: -Infinity,
        nextVariant: 0,
      };
      this.states.set(id, state);
    }
    return state;
  }
}
