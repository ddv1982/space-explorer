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
    return store.reload((local, saved) => {
      for (let i = 0; i < saved.length; i++) saved[i] |= local[i];
      return saved;
    });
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
// Regional bit 1 (mask 2) used to grant both the secret and its landing.
// Older tabs reject regional values above 3, so keep new secrets separate.
const legacySecret = 2;
const regions = planetJournal('regional', 3);
const secrets = planetJournal('secrets', 1);
export const letters = planetJournal('letters', 1);
const horizons = planetJournal('horizons', 63);
// How well the pilot and the living sky of a world know each other.
export const visitors = planetJournal('visitors', 7);
// Older clients reject a visitor mask above seven. A reply is not a replay entitlement.
export const bonds = planetJournal('bonds', 1);
export const atlas = landmarks.read;
// Bits 0–2 are the original recorded regions. Distinguish an actual visit
// from the coast being available to every pilot, even before first landing.
export const memory = { regions: 7, landed: 8, safe: 16, missing: 32 } as const;
// Append only. The first six bits of a memory belong to regional and ferry history.
export const echoes = [
  'farWake',
  'farBerth',
  'farDebris',
  'farPod',
  'farFreight',
  'farAce',
  'farWing',
  'farTower',
  'farShelter',
  'farSilence',
  'farEnd',
] as const;
export type Echo = (typeof echoes)[number];
export const memoryBit = (id: Echo) => 64 << echoes.indexOf(id);
const memories = planetJournal('memories', 2 ** (6 + echoes.length) - 1);

export function chapter(mask: number, history: number) {
  const recording = !!(history & memory.regions);
  const wonder = !!(mask & flags.wonder);
  const wildlife = !!(mask & flags.wildlife);
  const restored = !!(mask & flags.station);
  const home = !!(mask & flags.homecoming);
  const experiences = [recording, wildlife, wonder, restored, home];
  return {
    count: experiences.filter(Boolean).length,
    recording,
    wonder,
    wildlife,
    restored,
    home,
    visited: !!(mask || history),
    complete: experiences.every(Boolean),
  };
}

export function surveyTotal(book: number[]) {
  return book.reduce((sum, mask) => sum + surveysFound(mask), 0);
}
export function charted(prior: number, chart = 0) {
  return 1 | (chart << 1) | (prior & (flags.second | flags.station) ? 2 : 0) | (prior & flags.relay ? 4 : 0);
}
export function readAtlas() {
  const book = atlas(),
    regional = regions.read(),
    found = secrets.read(),
    extra = horizons.read();
  const all = book.map(
    (mask, i) =>
      mask | (regional[i] << site.station) | (found[i] << site.secret) | ((extra[i] << site.wonder) & allDiscoveries)
  );
  const ports = all.map((mask, i) => charted(mask, (extra[i] >> 4) | (regional[i] & legacySecret)));
  // Older saves unlocked the recording at the third landmark. Preserve
  // that entitlement without giving a new relay a story it hasn't played.
  const history = memories.read().map((bits, i) => bits || (all[i] & flags.relay ? 4 : 0));
  const chapters = all.map((mask, i) => chapter(mask, history[i]));
  return {
    book,
    letters: letters.read(),
    all,
    ports,
    history,
    chapters,
    get completed() {
      return chapters.filter((c) => c.complete).length;
    },
    get aurora() {
      return chapters.every((c) => c.recording);
    },
    get oriole() {
      return chapters.every((c) => c.recording && c.wonder);
    },
    get total() {
      return surveyTotal(book);
    },
  };
}
export type Atlas = ReturnType<typeof readAtlas>;
export const saveMemory = memories.add;
export function chartRegion(level: number, region: number) {
  if (region) horizons.add(level, 1 << (region + 3));
}
export function logRegion(level: number, index: number) {
  if (index < site.station) landmarks.add(level, 1 << index);
  else if (index === site.station) regions.add(level, 1);
  else if (index === site.secret) secrets.add(level, 1);
  else horizons.add(level, 1 << (index - site.wonder));
}

export const finishes = [
  { name: 'Polar', colour: 0xffffff, required: 0 },
  { name: 'Lagoon', colour: 0x88eaff, required: 20 },
  { name: 'Ember', colour: 0xffac78, required: 40 },
  { name: 'Iris', colour: 0xd7acff, required: 60 },
  { name: 'Horizon', colour: 0xffdc87, required: 0 },
  { name: 'Explorer', colour: 0xff9876, required: 0 },
  { name: 'Zenith', colour: 0xff69b0, required: 0 },
];
const paint = createStoredPreference('space-explorer.roverPaint.v1', (v) =>
  typeof v === 'number' && Number.isInteger(v) && finishes[v] ? v : 0
);
export function paintUnlocked(i: number, { ports, total, completed, all }: Atlas) {
  const finish = finishes[i];
  if (finish?.name === 'Zenith') return all.every((mask) => mask === allDiscoveries);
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
