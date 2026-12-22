/** Moving pieces a ground may draw over itself. */
export const PARTS = 8;

/** One world seen from a low pass. `source` is GLSL: see `terrainShader`. */
export interface Ground {
  /** Lit colour and `-form` in `assets/lowpass`. */
  file: string;
  /** One more sheet for whatever moves: a current, gears, crystals. */
  detail: string;
  /** The bank of cloud at full cover. The crossing opens from the same colour. */
  veil: number;
  /** Light thrown when something heavy falls. */
  ember: number;
  /** What a ship leaves on it. Open sky takes nothing. */
  casts?: 'shadow' | 'reflection' | 'nothing';
  source: string;
  /** Fills `parts` with four numbers per moving piece. Both clocks stop whenever the scenery is held. */
  move?(seconds: number, parts: number[], beat: number): void;
}
