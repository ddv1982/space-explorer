import { vehicles, type Surface } from '@/config/surfaces';
import { trails } from '@/config/trails';
import type { ShipHullId } from '@/config/shipHulls';
import type { AtlasFeature } from './atlasFilm';

const skyAssets = ['surface-air', 'surface-flow'];

export function hasStandardVersion(key: string) {
  return /^(profile-|surface-(gear|vehicle|basalt|grotto)$)/.test(key);
}

// Request only the sheets used by this visit. A journal thumbnail is a
// separate DOM image and never needs a GPU texture in the scene.
export function requiredAssets(world: Surface, hull: ShipHullId, feature?: AtlasFeature) {
  if (feature === 'home' || feature === 'origin') return skyAssets;
  if (feature === 'echo') return [...skyAssets, 'surface-relics', 'surface-monuments'];
  const plan = trails[world.event];
  const sheets = [...skyAssets];
  if (world.event === 'gravity') sheets.push('surface-stone');
  if (!feature) {
    sheets.push('profile-' + hull, 'surface-basalt');
    if (!vehicles[world.vehicle].lift) sheets.push('surface-vehicle', 'surface-wheel', 'surface-gear');
    if (world.event === 'suns' || world.event === 'sails') sheets.push('surface-monuments');
    if (world.event === 'shoal') sheets.push('surface-grotto', 'surface-crystal');
    if (world.event === 'clock' || world.event === 'beacon') sheets.push('surface-rail', 'surface-coaches');
    if (world.event === 'clock') sheets.push('surface-escapement');
    if (world.event === 'choir') sheets.push('surface-crystal');
    if (plan.landmark !== undefined)
      sheets.push(plan.relics[plan.landmark] < 6 ? 'surface-relics' : 'surface-monuments');
  }
  return [...new Set(sheets)];
}
