import { planetJournal } from '@/config/atlas';
import { sights } from '@/config/sights';
import { surfaces } from '@/config/surfaces';
import { type Region } from '@/config/regions';
import { hours, phase } from './fieldTrip';
import { offsetTo, regionAt } from './survey';

const album = planetJournal('sights', 7);
export const recordedSights = (level: number) => album.read()[level - 1];
export const activities = ['Frame', 'Repair', 'Listen'] as const;
export const sightRange = 155;

export class Sights {
  readonly places;
  tracked?: Region;
  recorded: number;
  constructor(readonly level: number) {
    this.places = sights[surfaces[level - 1].event];
    this.recorded = recordedSights(level);
  }
  record(region: Region) {
    if (this.tracked === region) this.tracked = undefined;
    const bit = 1 << region;
    if (this.recorded & bit) return;
    this.recorded |= bit;
    album.add(this.level, bit);
  }
  cue(x: number, hour: number) {
    const region = regionAt(x);
    const [at, when, title] = this.places[region];
    const distance = offsetTo(x, at);
    if (Math.abs(distance) > sightRange) return;
    const known = !!(this.recorded & (1 << region));
    const wait = !known && phase(hour) !== when;
    const label = wait ? 'Set ' + hours[when] : known && region === 1 ? 'Review' : activities[region];
    const hint =
      title +
      ' · ' +
      (wait ? 'Best at ' + hours[when] : ['Frame the view', 'Local machinery', 'Listen to the landscape'][region]);
    return { action: 'sight' as const, region, label, hint, wait };
  }
}
