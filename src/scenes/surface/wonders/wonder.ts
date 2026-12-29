import type Phaser from 'phaser';
import type { Surface } from '@/config/surfaces';
import type { Rover } from '@/systems/exploration/rover';
import type { Tempo, Visitor } from '@/systems/exploration/visitor';
import { moduleRequest } from '../../shared/moduleRequest';
import type { Light } from '../light';

export type Voice = (
  hz: number,
  wave?: OscillatorType,
  rate?: number
) => (level: number, pitch: number, pan?: number) => void;

/** The one living thing of a world that is far bigger than the pilot. */
export interface Wonder {
  tempo: Tempo;
  /** How many uniform vectors its shader needs, when that is more than any graphics chip has. */
  vectors?: number;
  view(
    scene: Phaser.Scene,
    rover: Rover,
    visitor: Visitor
  ): {
    /** Before the ground is drawn: decide how it looks and what light it casts. */
    shine(left: number, z: number, light: Light): void;
    /** After the ground is drawn, in the same projection. `deep` ground has a bank behind the road. */
    draw(left: number, base: number, z: number, light: Light, deep: boolean): void;
  };
  song(
    voice: Voice,
    chord: readonly number[],
    visitor: Visitor
  ): {
    idle(): void;
    update(light: Light, now: number): void;
  };
}

export interface Guest {
  current?: { living: Wonder; visitor: Visitor };
}

const worlds: Partial<Record<Surface['event'], (signal?: AbortSignal) => Promise<{ wonder: Wonder }>>> = {
  shoal: moduleRequest(() => import('./shoal')),
  leviathan: moduleRequest(() => import('./leviathan')),
  embers: moduleRequest(() => import('./embers')),
  clock: moduleRequest(() => import('./clock')),
  nursery: moduleRequest(() => import('./nursery')),
  beacon: moduleRequest(() => import('./beacon')),
  choir: moduleRequest(() => import('./choir')),
  windows: moduleRequest(() => import('./windows')),
  sails: moduleRequest(() => import('./sails')),
  gravity: moduleRequest(() => import('./gravity')),
  garden: moduleRequest(() => import('./garden')),
  suns: moduleRequest(() => import('./suns')),
  migration: moduleRequest(() => import('./migration')),
  dawn: moduleRequest(() => import('./dawn')),
};

/** An old graphics chip that cannot draw it gets the world without it. */
export function drawable(gl: WebGLRenderingContext, { vectors }: Wonder) {
  if (!vectors) return true;
  const precision = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT)?.precision ?? 0;
  return precision > 0 && gl.getParameter(gl.MAX_FRAGMENT_UNIFORM_VECTORS) >= vectors;
}

/** A transient failure gets one fresh request without making the landing wait. */
export async function requestWonder({ event }: Surface, signal: AbortSignal) {
  for (let attempt = 0; attempt < 2 && !signal.aborted; attempt++) {
    try {
      return (await worlds[event]?.(signal))?.wonder;
    } catch {
      // The surface is still playable offline. A replay offers an explicit retry.
    }
  }
}
