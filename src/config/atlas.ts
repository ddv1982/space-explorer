import { createStoredPreference } from '@/storage/storedPreference';
import { chartedWorld, discoveries, updateChart, wonder } from './horizons';
import { surveysFound } from './expedition';

// One five-bit field per world. Bits 0–2 are the landmarks, bits 3–4 are samples.
// A found lighthouse (bit 2) also owns that world's voice recording.
const journal = createStoredPreference('space-explorer.atlas.v1', (value) =>
  Array.from({ length: 14 }, (_, i) => {
    const n: unknown = Array.isArray(value) ? value[i] : 0;
    return typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 31 ? n : 0;
  })
);

export function atlas() {
  const local = journal.get();
  const saved = journal.reload();
  for (let i = 0; i < saved.length; i++) saved[i] |= local[i];
  return saved;
}

export function recordDiscovery(level: number, index: number) {
  const book = atlas();
  book[level - 1] |= 1 << index;
  journal.set(book);
  return book;
}

export function surveyTotal(book: number[]) {
  return book.reduce((sum, mask) => sum + surveysFound(mask), 0);
}

export const finishes = [
  { name: 'Polar', colour: 0xffffff, required: 0 },
  { name: 'Lagoon', colour: 0x88eaff, required: 20 },
  { name: 'Ember', colour: 0xffac78, required: 40 },
  { name: 'Iris', colour: 0xd7acff, required: 60 },
  { name: 'Horizon', colour: 0xffdc87, required: 0 },
];
const paint = createStoredPreference('space-explorer.roverPaint.v1', (v) =>
  typeof v === 'number' && Number.isInteger(v) && finishes[v] ? v : 0
);
export function paintUnlocked(i: number, book: number[]) {
  const finish = finishes[i];
  return finish?.name === 'Horizon'
    ? chartedWorld(regionalBook(book))
    : !!finish && finish.required <= surveyTotal(book);
}
export function roverPaint(book: number[]) {
  const chosen = finishes[paint.get()];
  return paintUnlocked(paint.get(), book) ? chosen : finishes[0];
}
export function choosePaint(i: number) {
  if (paintUnlocked(i, atlas())) paint.set(i);
}

// Keep the original journal and its 70-discovery rewards readable by older versions.
const extras = createStoredPreference('space-explorer.regional.v1', (value) =>
  Array.from({ length: 14 }, (_, i) => {
    const mask = Array.isArray(value) ? value[i] : 0;
    return Number.isInteger(mask) && mask >= 0 && mask <= 3 ? Number(mask) : 0;
  })
);
export function regionalBook(book = atlas()) {
  const local = extras.get(),
    saved = extras.reload();
  const extra = discoveries();
  return book.map((mask, i) => mask | ((local[i] | saved[i]) << 5) | extra[i]);
}
export function regionalMask(level: number) {
  return regionalBook()[level - 1];
}
export function logRegion(level: number, index: number) {
  if (index >= wonder) updateChart(level, 1 << (index - wonder));
  else if (index < 5) recordDiscovery(level, index);
  else {
    const local = extras.get(),
      saved = extras.reload();
    saved[level - 1] |= 1 << (index - 5);
    extras.set(saved.map((mask, i) => mask | local[i]));
  }
  return regionalMask(level);
}
