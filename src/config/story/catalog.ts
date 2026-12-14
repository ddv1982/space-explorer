import { chapters, opening, script, voices } from './chapters.ts';
import { recordings } from './recordings.ts';

// Vite supplies this data in the same versioned asset as the level definitions.
export const story = { chapters, opening, script, voices, recordings };
