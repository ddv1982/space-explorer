import { createStoredPreference } from '@/storage/storedPreference';
import { flags, original, site, allDiscoveries, worlds, journalGoals } from './discoveries';
import { surveysFound } from './expedition';

// Merge per-planet bitsets, including discoveries from older releases.
// Read once per view, and merge concurrent changes before writing a single key.
export function planetJournal(key: string, limit: number) {
  const store = createStoredPreference('space-explorer.' + key + '.v1', (value) =>
    Array.from({ length: worlds }, (_, i) => {
      const bits: unknown = Array.isArray(value) ? value[i] : 0;
      return typeof bits === 'number' && Number.isInteger(bits) && bits >= 0 && bits <= limit ? bits : 0;
    })
  );
  function read() {
    const local = store.get(),
      saved = store.reload();
    for (let i = 0; i < saved.length; i++) saved[i] |= local[i];
    return saved;
  }
  return {
    read,
    add(level: number, bits: number) {
      const book = read();
      book[level - 1] |= bits;
      store.set(book);
    },
  };
}
const landmarks = planetJournal('atlas', original);
const regions = planetJournal('regional', 3);
const horizons = planetJournal('horizons', 63);
export const atlas = landmarks.read;

export function surveyTotal(book: number[]) {
  return book.reduce((sum, mask) => sum + surveysFound(mask), 0);
}
export function charted(prior: number, chart = 0) {
  return (
    1 | (chart << 1) | (prior & (flags.second | flags.station) ? 2 : 0) | (prior & (flags.relay | flags.secret) ? 4 : 0)
  );
}
export function readAtlas() {
  const book = atlas(),
    regional = regions.read(),
    extra = horizons.read();
  const all = book.map(
    (mask, i) => mask | (regional[i] << site.station) | ((extra[i] << site.wonder) & allDiscoveries)
  );
  const ports = all.map((mask, i) => charted(mask, extra[i] >> 4));
  const completed = all.filter((mask) => mask === allDiscoveries).length;
  return { book, all, ports, completed, total: surveyTotal(book) };
}
export type Atlas = ReturnType<typeof readAtlas>;
export function chartRegion(level: number, region: number) {
  if (region) horizons.add(level, 1 << (region + 3));
}
export function logRegion(level: number, index: number) {
  if (index < site.station) landmarks.add(level, 1 << index);
  else if (index < site.wonder) regions.add(level, 1 << (index - site.station));
  else horizons.add(level, 1 << (index - site.wonder));
}

export const finishes = [
  { name: 'Polar', colour: 0xffffff, required: 0 },
  { name: 'Lagoon', colour: 0x88eaff, required: 20 },
  { name: 'Ember', colour: 0xffac78, required: 40 },
  { name: 'Iris', colour: 0xd7acff, required: 60 },
  { name: 'Horizon', colour: 0xffdc87, required: 0 },
  { name: 'Explorer', colour: 0xff9876, required: 0 },
];
const paint = createStoredPreference('space-explorer.roverPaint.v1', (v) =>
  typeof v === 'number' && Number.isInteger(v) && finishes[v] ? v : 0
);
export function paintUnlocked(i: number, { ports, total, completed }: Atlas) {
  const finish = finishes[i];
  if (finish?.name === 'Explorer') return completed >= journalGoals.explorer;
  return finish?.name === 'Horizon' ? ports.includes(7) : !!finish && finish.required <= total;
}
export function roverPaint(book: Atlas) {
  const i = paint.get();
  return paintUnlocked(i, book) ? finishes[i] : finishes[0];
}
export function choosePaint(i: number, book: Atlas) {
  if (paintUnlocked(i, book)) paint.set(i);
}
