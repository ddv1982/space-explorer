interface Size {
  width: number;
  height: number;
}

/** Half the logical hull width, shared by touch steering, dash and automatic braking. */
export const FLIGHT_EDGE_MARGIN = 18;

const PANORAMIC_WIDTH = 1280;
const MIN_ENCOUNTER_WIDTH = 1024;

/** Keep ordinary windows full width. Blend down to the cap between 16:9 and 21:9
 * so a one-pixel resize across the threshold cannot suddenly move the fleet. */
export function combatWidth({ width, height }: Size): number {
  if (width <= PANORAMIC_WIDTH) return width;
  const standard = height * (16 / 9);
  if (width <= standard) return width;
  const ultrawide = height * (21 / 9);
  if (width >= ultrawide || standard <= PANORAMIC_WIDTH) return PANORAMIC_WIDTH;
  const blend = (width - standard) / (ultrawide - standard);
  return Math.round(standard + (PANORAMIC_WIDTH - standard) * blend);
}

/** Ordinary waves keep their previous spacing, leaving the shoulders open for manoeuvres. */
export function encounterWidth(size: Size): number {
  return Math.min(combatWidth(size), Math.max(MIN_ENCOUNTER_WIDTH, Math.round(size.height * 1.2)));
}

export function flightInset(size: Size): number {
  return (size.width - combatWidth(size)) / 2;
}

/** Screen x for a normalized flight bearing in scenes that keep a fixed camera. */
export function flightX(size: Size, bearing: number) {
  return size.width / 2 + (bearing - 0.5) * combatWidth(size);
}
