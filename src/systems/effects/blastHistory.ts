const BLAST_COALESCE_MS = 36;
const BLAST_COALESCE_DIST_SQ = 44 * 44;
const RECENT_BLAST_SLOTS = 6;

interface RecentBlast {
  x: number;
  y: number;
  time: number;
}

/** Coalesce smoke from adjacent explosions without allocating on repeated hits. */
export class BlastHistory {
  private readonly slots: RecentBlast[] = Array.from({ length: RECENT_BLAST_SLOTS }, () => ({
    x: 0,
    y: 0,
    time: -Infinity,
  }));
  private cursor = 0;
  record(x: number, y: number, now: number) {
    let clustered = false;
    for (const blast of this.slots) {
      if (now - blast.time > BLAST_COALESCE_MS) continue;
      const dx = x - blast.x,
        dy = y - blast.y;
      if (dx * dx + dy * dy <= BLAST_COALESCE_DIST_SQ) {
        clustered = true;
        break;
      }
    }
    const slot = this.slots[this.cursor];
    slot.x = x;
    slot.y = y;
    slot.time = now;
    this.cursor = (this.cursor + 1) % this.slots.length;
    return clustered;
  }
}
