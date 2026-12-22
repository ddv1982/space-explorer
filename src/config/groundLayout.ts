/** Every ground sheet repeats this many times per lap. */
export const GROUND_TILES = 14;
/** The road ends and the bank breaks off here, in game pixels in front of the wheels. */
export const LIP = 60;

// Distance from the middle of the road against height on the sheet. The road is seen at a
// shallow angle and gets little of the sheet. The bank faces the lens and gets most of it.
const LAYOUT = [
  [-180, 0.004],
  [-48, 0.1],
  [48, 0.26],
  [64, 0.31],
  [304, 0.93],
  [1580, 0.996],
] as const;

/** Where a distance from the road lies on the ground sheet. */
export function sheetRow(d: number) {
  const i = Math.max(
    1,
    LAYOUT.findIndex(([at]) => d <= at)
  );
  const [d0, v0] = LAYOUT[i - 1]!,
    [d1, v1] = LAYOUT[i]!;
  return v0 + ((v1 - v0) * (d - d0)) / (d1 - d0);
}

/** The inverse, for painting the sheet. */
export function sheetDepth(v: number) {
  const i = Math.max(
    1,
    LAYOUT.findIndex(([, at]) => v <= at)
  );
  const last = i < 1 ? LAYOUT.length - 1 : i;
  const [d0, v0] = LAYOUT[last - 1]!,
    [d1, v1] = LAYOUT[last]!;
  return d0 + ((d1 - d0) * (v - v0)) / (v1 - v0);
}
