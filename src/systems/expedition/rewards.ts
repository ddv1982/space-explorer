import { getShipHull } from '@/config/shipHulls';
import { hasSurvey, surveyBit } from '@/config/expedition';
import {
  MAX_CURRENT_SHIELDS,
  updatePlayerState,
  setRunSummary,
  type PlayerStateRegistry,
  type PlayerStateData,
} from '../PlayerState';

type Crossing = Pick<PlayerStateData, 'level' | 'passages'>;
export function earnedLaunchShield({ level, passages = 0 }: Crossing) {
  return hasSurvey(passages, surveyBit(level, 0)) && hasSurvey(passages, surveyBit(level, 1));
}
export function recoveredDrive({ level, passages = 0 }: Crossing) {
  return level >= 3 && hasSurvey(passages, surveyBit(level, 2));
}

/** The passage keeps a local snapshot, including escape points earned before this pickup. */
export function collectContact(registry: PlayerStateRegistry, state: PlayerStateData, index: number) {
  const bit = surveyBit(state.level, index);
  if (hasSurvey(state.passages ?? 0, bit)) return 0;
  const reward = index === 2 ? 750 : 350;
  state.passages = (state.passages ?? 0) + bit;
  state.score += reward;
  updatePlayerState(registry, { passages: state.passages, score: state.score });
  setRunSummary(registry, { finalScore: state.score });
  return reward;
}

export function launchShields(state: PlayerStateData) {
  return Math.min(
    MAX_CURRENT_SHIELDS,
    state.upgrades.shield +
      getShipHull(state.hull).startingShields +
      Number(earnedLaunchShield(state)) +
      Number(state.discipline === 'guard') +
      Number(state.fieldwork?.kit?.sector === state.level + 1 && state.fieldwork.kit.item === 'Barrier')
  );
}
