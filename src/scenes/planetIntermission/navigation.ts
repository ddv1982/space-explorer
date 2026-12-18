/** The next purchasable card after `startIndex`, wrapping; -1 when none is left. */
export function findNextPurchasableAfter(purchasable: readonly boolean[], startIndex: number): number {
  const total = purchasable.length;
  for (let step = 1; step <= total; step++) {
    const index = (startIndex + step) % total;
    if (purchasable[index]) return index;
  }
  return -1;
}
