/** Centres and height in CSS pixels. The caller supplies eligible controls in reading order. */
interface FocusBox {
  x: number;
  y: number;
  height: number;
}

// A row can include short system buttons beside a full-height upgrade card.
function sameRow(a: FocusBox, b: FocusBox) {
  return Math.abs(a.y - b.y) < Math.max(a.height, b.height) / 2;
}

export function focusTarget<T extends FocusBox>(
  origin: FocusBox,
  candidates: readonly T[],
  direction: string,
  column = origin.x
): T | undefined {
  const horizontal = direction === 'ArrowLeft' || direction === 'ArrowRight';
  const sign = direction === 'ArrowRight' || direction === 'ArrowDown' ? 1 : -1;
  let nearest: T | undefined;
  let distance = Infinity;
  for (const box of candidates) {
    if (sameRow(origin, box) !== horizontal) continue;
    const step = sign * (horizontal ? box.x - origin.x : box.y - origin.y);
    if (step > 0 && step < distance) {
      nearest = box;
      distance = step;
    }
  }
  if (horizontal || !nearest) return nearest;

  // Choose within that row. Keep reading order when fractional flex widths
  // put two choices less than a pixel apart in distance from the column.
  let best = nearest;
  let offset = Infinity;
  for (const box of candidates) {
    if (!sameRow(nearest, box) || sameRow(origin, box)) continue;
    const side = Math.abs(box.x - column);
    if (side < offset - 1) {
      best = box;
      offset = side;
    }
  }
  return best;
}
