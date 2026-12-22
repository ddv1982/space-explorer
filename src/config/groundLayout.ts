/** Every ground sheet repeats this many times per lap. */
export const GROUND_TILES = 14;
/** The road ends and the bank breaks off here, in game pixels in front of the wheels. */
export const LIP = 60;

// Distance from the middle of the road against height on the sheet. The road is seen at a
// shallow angle and gets little of the sheet. The bank faces the lens and gets most of it.
// The sheet repeats both ways on the GPU, so a margin above and below keeps the deep bank's
// small mipmaps out of the far shoulder.
const LAYOUT = [
  [-180, 0.02],
  [-48, 0.1],
  [48, 0.26],
  [64, 0.31],
  [304, 0.92],
  [1580, 0.98],
] as const;

/** The stretch of the layout that holds a value. Past either end, its last stretch runs on. */
function stretch(value: number, side: 0 | 1) {
  const end = LAYOUT.findIndex((point) => value <= point[side]);
  const i = end < 0 ? LAYOUT.length - 1 : Math.max(1, end);
  return [...LAYOUT[i - 1]!, ...LAYOUT[i]!] as const;
}

/** Where a distance from the road lies on the ground sheet. */
export function sheetRow(d: number) {
  const [d0, v0, d1, v1] = stretch(d, 0);
  return v0 + ((v1 - v0) * (d - d0)) / (d1 - d0);
}

/** The inverse, for painting the sheet. */
export function sheetDepth(v: number) {
  const [d0, v0, d1, v1] = stretch(v, 1);
  return d0 + ((d1 - d0) * (v - v0)) / (v1 - v0);
}
