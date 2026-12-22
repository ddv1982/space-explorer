interface Size {
  width: number;
  height: number;
}

/** Half the logical hull width, shared by touch steering, dash and automatic braking. */
export const FLIGHT_EDGE_MARGIN = 18;
export const HULL_HALF_HEIGHT = 22;

// The pilot starts a fixed distance above the bottom. Scale incoming
// motion at launch, never the player, reward values or authored timers.
export function approachScale(height: number) {
  return height < 600 ? Math.max(0.56, height / 600) : Math.min(1.14, Math.max(1, height / 740));
}

/** How much larger than its hitbox a ship is drawn. Phones keep the close framing; wide views show the hull. */
export function hullScale(size: Size) {
  const span = Math.min(combatWidth(size), (size.height * 16) / 9);
  return Math.min(1.3, Math.max(1, 1 + ((span - 480) / 640) * 0.3));
}

const MAX_FLIGHT_BUFFER = 80;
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

/** Use only the visible sky outside combat. Keep the centre and all formation bearings fixed. */
export function movementBuffer(size: Size, width = combatWidth(size)): number {
  return Math.min(MAX_FLIGHT_BUFFER, (size.width - width) / 2);
}

/** Store an aim point relative to the pilot's range so it survives a change of window shape. */
export function movementFraction(size: Size, x: number): number {
  const width = combatWidth(size);
  const buffer = movementBuffer(size, width);
  return (x + buffer) / (width + 2 * buffer);
}

export function movementX(size: Size, fraction: number): number {
  const width = combatWidth(size);
  const buffer = movementBuffer(size, width);
  return fraction * (width + 2 * buffer) - buffer;
}

export function clampFlightX(size: Size, x: number, margin = 0): number {
  const width = combatWidth(size);
  const inset = margin - movementBuffer(size, width);
  return Math.max(inset, Math.min(width - inset, x));
}

/** Fold the wing inward where following the preferred shoulder would lose the drone. */
export function companionX(size: Size, x: number, offset: number) {
  // Reserve one formation spacing at each edge. As the pilot crosses
  // that lane, the support craft slides behind instead of jumping sides.
  return clampFlightX(size, x + offset, FLIGHT_EDGE_MARGIN + Math.abs(offset));
}

/** Projectiles are culled every frame, without allocating a bounds object per shot. */
export function outsideFlightArea(size: Size, x: number, y: number, padding = 20): boolean {
  const width = combatWidth(size);
  const reach = movementBuffer(size, width) + padding;
  return x < -reach || x > width + reach || y < -padding || y > size.height + padding;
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
