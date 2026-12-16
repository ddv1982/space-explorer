import { regionAt } from './survey';

// A covered section of track links the repaired station with its remote site.
// Its mouth is inside the existing terrain span, even on the western spur.
export function hiddenPass(from: number, points: number[], landing?: number) {
  const east = landing === undefined && regionAt(from) !== 2;
  const mouth = landing !== undefined ? from : east ? points[5] : points[6];
  const direction = east ? 1 : -1;
  const destination = landing ?? (east ? points[6] - 76 : points[5]);
  return {
    from,
    mouth,
    direction,
    destination,
    remaining(x: number) {
      return 580 - (x - mouth) * direction;
    },
  };
}
export type HiddenPass = ReturnType<typeof hiddenPass>;
