import { flags } from '@/config/discoveries';
import { CROSSINGS } from '@/config/crossings';
import { EXPEDITION, hasSurvey, surveyBit, surveysFound } from '@/config/expedition';
import { flightDetails } from '@/config/flightDetails';
import type { Line } from '@/config/story/chapters';
import { story } from '@/config/story/catalog';
import type { PlayerStateData } from '../PlayerState';
import { storyFlight } from '../expedition/modes';
import { rescueCall } from './consequences';

// Reconstruct earned entries from existing checkpoint flags. Never persist a second history.
export function contactRecords(state: PlayerStateData, level: number) {
  const route = CROSSINGS[level - 1];
  const labels = [route.signal, route.sight, 'Fold in the starlight'];
  const stories = [route.echo, route.encounter, story.log.fold];
  const calls: (Line | undefined)[] = [];
  const wake = storyFlight(state.voyage) && level === 1 && hasSurvey(state.surveys ?? 0, surveyBit(1, 2));
  if (storyFlight(state.voyage)) {
    if (level === CROSSINGS.length) {
      if (state.ferry === 'safe') {
        labels[0] = 'Lark • open channel';
        stories[0] = story.log.school;
      } else if (state.ferry === 'missing') {
        labels[0] = 'School frequency';
        stories[0] = story.log.rollCall;
      }
      if (state.korven === 'ally') {
        labels[1] = 'Korven • rear guard';
        stories[1] = story.log.rearGuard;
      } else if (state.veyra === 'rescued' || state.veyra === 'towed') {
        labels[1] = 'Veyra • port engine';
        stories[1] = story.log.engine;
      }
    }
    if (wake) {
      stories[0] = story.log.wake;
    }
    if (level === 7) {
      calls[0] = 'farWander';
      calls[1] = 'farAnswer';
    }
    if (level === 4) {
      calls[1] = 'counting';
    }
    if (level === 6) {
      calls[0] = 'wreckLog';
      labels[0] = 'Bulwark • black box';
      if (state.ferry === 'safe') {
        labels[1] = 'Lark';
        stories[1] = story.log.lark;
      } else if (state.ferry === 'missing') {
        labels[1] = 'Lark • empty berth';
        stories[1] = story.log.silence;
      }
    }
    if (level === 8 && hasSurvey(state.passages ?? 0, surveyBit(4, 1))) {
      calls[1] = 'lights';
    }
    if (level === 9) {
      calls[0] = 'foundry';
      calls[1] = 'foundryOrder';
      labels[0] = 'Abandoned dock';
    }
    if (level === 11 && hasSurvey(state.passages ?? 0, surveyBit(6, 0))) {
      labels[0] = 'Bulwark • drifting bow';
      stories[0] = story.log.recorder;
    }
    if (level === 12 && state.veyra === 'towed') {
      labels[0] = 'Peregrine repair dock';
      stories[0] = story.log.repair;
    }
  }
  return { labels, stories, calls, wake };
}

export function flightLog(state: PlayerStateData) {
  const entries: { level: number; title: string; detail: string }[] = [];
  for (let level = state.level; level >= 1; level--) {
    const add = (title: string, detail: string) => entries.push({ level, title, detail });
    const crew = rescueCall(level, 0);
    if ((state.fieldwork?.claims[level - 1] ?? 0) & flags.station) add(CROSSINGS[level - 1].name, story.log.station);
    if (state.rescues && state.rescues & (1 << (level - 1))) {
      add(crew ? story.voices[crew].name : 'Civilian transport', 'Escorted to safety.');
    }
    if (level === 6 && state.ferry === 'missing') add('Lark • missing', story.log.lost);
    if (level === 6 && state.ferry === 'safe') add('Lark', story.log.saved);
    if (level === 7 && state.halcyonRepaired) add('Halcyon', story.log.repairHull);
    if (level === 12 && state.veyra === 'rescued') add('Veyra', story.log.rescued);
    if (level === 13 && state.freed) add('Leviathan Migration', story.log.freed + surveysFound(state.freed));
    const { labels, stories, calls } = contactRecords(state, level);
    for (const [i, label] of labels.entries()) {
      if (!hasSurvey(state.passages ?? 0, surveyBit(level, i))) continue;
      const line = i === 2 && level === 5 ? 'relic' : calls[i];
      add(label, line ? story.script[line][1] : stories[i]);
    }
    const { echo } = flightDetails(level, state.runSeed, state.voyage?.mode === 'plus');
    EXPEDITION[level - 1].sites.forEach((site, i) => {
      if (hasSurvey(state.surveys ?? 0, surveyBit(level, i))) add(site.name, i === 1 && echo ? echo : site.discovery);
    });
  }
  return entries;
}

export function homecoming(state: PlayerStateData) {
  if (state.korven === 'ally') return 'Korven joined your side.';
  if (state.ferry === 'safe') return story.log.children;
  if (surveysFound(state.freed ?? 0) >= 2) return story.log.family;
  if (state.veyra === 'rescued') return story.log.veyra;
  if (state.defector) return story.log.defector;
  if (state.rescues) return 'Transports escorted · ' + surveysFound(state.rescues);
  return 'Kestrel recovered';
}
