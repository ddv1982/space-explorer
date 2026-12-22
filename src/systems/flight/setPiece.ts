import { ease } from './passage';

export const DESCENT_SECONDS = 3;
/** Strip lengths are measured in view widths. The fight drifts on over the same ground. */
const CRUISE = 0.15;
const DRIFT = 0.035;

interface SetPieceRoute {
  /** Route clock, which a duel holds. */
  seconds: number;
  start: number;
  /** Fight clock since the boss alarm. */
  bossSeconds: number;
  /** Seconds since the pass ended, or 0 while it is still flying. */
  ended: number;
}

/** A veil of ash hides the only moment at which the orbital view and the ground trade places. */
export function setPieceAt({ seconds, start, bossSeconds, ended }: SetPieceRoute, still: boolean) {
  const down = Math.min(1, Math.max(0, (seconds - start) / DESCENT_SECONDS));
  const up = Math.min(1, ended / DESCENT_SECONDS);
  const veil = (t: number) => (t > 0 && t < 1 ? ease(Math.min(t, 1 - t) * 2.6) : 0);
  const flown = Math.max(0, seconds - start);
  return {
    cover: up > 0 ? veil(up) : veil(down),
    ground: down >= 0.5 && up < 0.5,
    travel: still ? 0.35 : flown * CRUISE + bossSeconds * DRIFT,
  };
}
