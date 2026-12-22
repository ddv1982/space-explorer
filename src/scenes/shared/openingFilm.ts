import { moduleRequest } from './moduleRequest';

/** The first frame of the opening. The film starts to move from exactly this picture. */
export const OPENING_FIRST = '/assets/films/opening-first.webp';
export const loadOpening = moduleRequest(async () => (await import('@/films/opening')).createOpening, 4);
let prepared = false;

/**
 * Called while the menu is idle, so Launch plays the opening without a wait. It tries once per visit to the site:
 * the menu restarts often, and Launch must keep three attempts of its own.
 */
export async function prepareOpening() {
  const { saveData } = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection ?? {};
  if (saveData || prepared) return;
  prepared = true;
  new Image().src = OPENING_FIRST;
  await loadOpening();
}
