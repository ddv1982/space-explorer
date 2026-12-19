import type { Signal } from '@/config/recognition';

// Reveal the whole pattern in a held frame. During play each crest eases
// in and out so the short answering light never becomes a strobe.
export function signalLight({ beat }: Signal, ms: number) {
  if (!ms || !beat.length) return 1;
  let period = 0;
  for (const duration of beat) period += duration;
  let at = ms % period;
  for (let i = 0; i < beat.length; i++) {
    if (at < beat[i]) return i % 2 ? 0 : Math.sin((Math.PI * at) / beat[i]) ** 2;
    at -= beat[i];
  }
  return 0;
}
