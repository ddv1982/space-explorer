import type Phaser from 'phaser';
import type { Surface } from '@/config/surfaces';
import type { Rover } from '@/systems/exploration/rover';
import type { Tempo, Visitor } from '@/systems/exploration/visitor';
import type { Light } from '../light';

export type Voice = (
  hz: number,
  wave?: OscillatorType,
  rate?: number
) => (level: number, pitch: number, pan?: number) => void;

/** The one living thing of a world that is far bigger than the pilot. */
export interface Wonder {
  tempo: Tempo;
  view(
    scene: Phaser.Scene,
    rover: Rover,
    visitor: Visitor
  ): {
    /** Before the ground is drawn: decide how it looks and what light it casts. */
    shine(left: number, z: number, light: Light): void;
    /** After the ground is drawn, in the same projection. */
    draw(left: number, base: number, z: number, light: Light): void;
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

const worlds: Partial<Record<Surface['event'], () => Promise<{ wonder: Wonder }>>> = {
  shoal: () => import('./shoal'),
  leviathan: () => import('./leviathan'),
};

/** Each one ships in its own file. A landing never fails or waits long for it. */
export async function loadWonder({ event }: Surface): Promise<Wonder | undefined> {
  const load = worlds[event];
  if (!load) return;
  const patience = new Promise<undefined>((resolve) => setTimeout(resolve, 4000));
  try {
    return (await Promise.race([load(), patience]))?.wonder;
  } catch {
    return;
  }
}
