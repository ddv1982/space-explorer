import { hasSurvey, surveyBit, surveysFound } from '@/config/expedition';
import { getTotalLevels } from '@/config/LevelsConfig';
import type { PlayerStateData } from '../PlayerState';

import type { Line } from '@/config/story/chapters';
const crews = { 2: 'halcyon', 5: 'peregrine', 6: 'meridian', 9: 'orison' } as const;
export function rescueCall(level: number, mask: number) {
  if (!Object.prototype.hasOwnProperty.call(crews, level)) return;
  const port = level as keyof typeof crews;
  return rescued(mask, port) ? undefined : crews[port];
}
export function rescued(mask: number, sector: keyof typeof crews) {
  return (mask & (1 << (sector - 1))) !== 0;
}
export function finalReply(state: History): Line | undefined {
  const mask = state.rescues ?? 0;
  switch (resolution(state).id) {
    case 'guardian':
      return state.veyra && state.veyra !== 'withdrew' ? 'watch' : undefined;
    case 'home':
      if (state.veyra === 'rescued' && hasSurvey(state.passages ?? 0, surveyBit(4, 1))) return 'dinner';
      if (state.korven === 'ally') return 'rematch';
      return rescued(mask, 6) ? 'fleetHome' : undefined;
    case 'signal':
      if (state.korven === 'ally') return 'rematch';
      return rescued(mask, 9) ? 'broken' : undefined;
    case 'dawn':
      return rescued(mask, 2) ? 'dawnFleet' : undefined;
  }
}
type History = Pick<PlayerStateData, 'rescues' | 'passages' | 'freed' | 'truce' | 'veyra' | 'korven'>;
export function allied(rescues: number, truce = false) {
  return surveysFound(rescues) + Number(truce) >= 2;
}
export function canBridge(state: History) {
  const folded = Array.from({ length: getTotalLevels() }, (_, i) => surveyBit(i + 1, 2)).some((bit) =>
    hasSurvey(state.passages ?? 0, bit)
  );
  return folded && allied(state.rescues ?? 0, state.truce) && surveysFound(state.freed ?? 0) >= 2;
}
const finales = {
  home: {
    title: 'Homecoming',
    line: 'Kestrel follows your lights home.',
    reply: 'home',
    last: 'Every window in the harbour lights up.',
  },
  guardian: {
    title: 'The Guardian',
    line: 'You stay to keep the crossing open.',
    reply: 'guardian',
    last: 'The next lost ship hears your voice.',
  },
  signal: {
    title: 'The Last Signal',
    line: 'Kestrel clears the gate. You sever the link.',
    reply: 'signal',
    last: 'For the first time, tomorrow is quiet.',
  },
  dawn: {
    title: 'Eternal Dawn',
    line: 'The fleet and the rays carry the signal together.',
    reply: 'dawn',
    last: 'Two worlds wake under the same dawn.',
  },
} as const;
type Outcome = keyof typeof finales;
// The final crossing uses the same durable survey bits as every other world.
export function resolution(state: History) {
  const log = state.passages ?? 0;
  const cut = hasSurvey(log, surveyBit(getTotalLevels(), 0));
  const stay = hasSurvey(log, surveyBit(getTotalLevels(), 1));
  const id: Outcome = cut && stay && canBridge(state) ? 'dawn' : stay ? 'guardian' : cut ? 'signal' : 'home';
  return { id, ...finales[id] };
}
