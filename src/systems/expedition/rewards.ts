import { hasSurvey, surveyBit } from '@/config/expedition';
import type { PlayerStateData } from '../playerState/types';

type Crossing = Pick<PlayerStateData, 'level' | 'passages'>;
export function earnedLaunchShield({ level, passages = 0 }: Crossing) {
  return hasSurvey(passages, surveyBit(level, 0)) && hasSurvey(passages, surveyBit(level, 1));
}
export function recoveredDrive({ level, passages = 0 }: Crossing) {
  return level >= 3 && hasSurvey(passages, surveyBit(level, 2));
}
