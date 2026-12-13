import { hasSurvey, surveyBit, surveysFound } from '@/config/expedition';
import { getTotalLevels } from '@/config/LevelsConfig';
import type { PlayerStateData } from '../PlayerState';

type History = Pick<PlayerStateData, 'rescues' | 'passages' | 'freed' | 'truce'>;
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
    reply: '“Control, do you have room for one more ship?”',
    last: 'Every window in the harbour lights up.',
  },
  guardian: {
    title: 'The Guardian',
    line: 'You stay to keep the crossing open.',
    reply: '“I will bring them home. Keep a light on for me.”',
    last: 'The next lost ship hears your voice.',
  },
  signal: {
    title: 'The Last Signal',
    line: 'Kestrel clears the gate. You sever the link.',
    reply: '“We are through. You can let go now.”',
    last: 'For the first time, tomorrow is quiet.',
  },
  dawn: {
    title: 'Eternal Dawn',
    line: 'The fleet and the rays carry the signal together.',
    reply: '“Both skies are open. Everybody can come home.”',
    last: 'Two worlds wake under the same dawn.',
  },
};
// The final crossing uses the same durable survey bits as every other world.
export function resolution(state: History) {
  const log = state.passages ?? 0;
  const cut = hasSurvey(log, surveyBit(getTotalLevels(), 0));
  const stay = hasSurvey(log, surveyBit(getTotalLevels(), 1));
  const id = cut && stay && canBridge(state) ? 'dawn' : stay ? 'guardian' : cut ? 'signal' : 'home';
  return { id, ...finales[id] };
}
