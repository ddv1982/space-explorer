interface Size {
  width: number;
  height: number;
}

const COMPACT_WIDTH = 1024;

/** Full width through 16:9. Short phone windows keep the whole screen. */
export function combatWidth({ width, height }: Size): number {
  return width <= COMPACT_WIDTH ? width : Math.min(width, Math.max(COMPACT_WIDTH, Math.round((height * 16) / 9)));
}

/** Ordinary waves keep their previous spacing, leaving the shoulders open for manoeuvres. */
export function encounterWidth({ width, height }: Size): number {
  return Math.min(width, Math.max(COMPACT_WIDTH, Math.round(height * 1.2)));
}

export function flightInset(size: Size): number {
  return (size.width - combatWidth(size)) / 2;
}

/** Screen x for a normalized flight bearing in scenes that keep a fixed camera. */
export function flightX(size: Size, bearing: number) {
  return size.width / 2 + (bearing - 0.5) * combatWidth(size);
}
