/** Logical size of each frame in the hazard beam strip. */
export const BEAM_TEXTURE_WIDTH = 32;
export const BEAM_TEXTURE_HEIGHT = 128;
/** Share of a vertical beam's width that hurts: the bright core, not the faint outer glow. */
export const BEAM_HIT_FRACTION = 14 / BEAM_TEXTURE_WIDTH;
/** The pilot is 24 px wide. Only the marked opening should be passable. */
export const LATTICE_CORE_SPACING = 16;
