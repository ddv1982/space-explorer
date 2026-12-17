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
  const stories = [route.echo, route.encounter, 'Space falls silent. A star is burning inside the ring.'];
  const calls: (Line | undefined)[] = [];
  const wake = storyFlight(state.voyage) && level === 1 && hasSurvey(state.surveys ?? 0, surveyBit(1, 2));
  if (storyFlight(state.voyage)) {
    if (level === CROSSINGS.length) {
      if (state.ferry === 'safe') {
        labels[0] = 'Lark • open channel';
        stories[0] = 'A child on Lark is counting every ship that comes through.';
      } else if (state.ferry === 'missing') {
        labels[0] = 'School frequency';
        stories[0] = 'Meridian leaves a gap in the roll call. Nobody talks over it.';
      }
      if (state.korven === 'ally') {
        labels[1] = 'Korven • rear guard';
        stories[1] = 'The pilot you spared is flying behind the slowest transport.';
      } else if (state.veyra === 'rescued' || state.veyra === 'towed') {
        labels[1] = 'Veyra • port engine';
        stories[1] = 'Her port engine skips a beat. Then it catches.';
      }
    }
    if (wake) {
      stories[0] = 'Two engine trails. The second turns away from the gate.';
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
        stories[1] = 'Small hands wave from the observation deck.';
      } else if (state.ferry === 'missing') {
        labels[1] = 'Lark • empty berth';
        stories[1] = 'A yellow mooring light still blinks. No answer on the school frequency.';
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
      stories[0] = 'The recorder key still opens the bridge. A map of the evacuation tunnels flickers to life.';
    }
    if (level === 12 && state.veyra === 'towed') {
      labels[0] = 'Peregrine repair dock';
      stories[0] = 'A new port engine. Veyra has painted your call sign on it.';
    }
  }
  return { labels, stories, calls, wake };
}

export function flightLog(state: PlayerStateData) {
  const entries: { level: number; title: string; detail: string }[] = [];
  for (let level = state.level; level >= 1; level--) {
    const add = (title: string, detail: string) => entries.push({ level, title, detail });
    const crew = rescueCall(level, 0);
    if ((state.fieldwork?.claims[level - 1] ?? 0) & flags.station)
      add(CROSSINGS[level - 1].name, 'Weather station restored. The port is guiding ships home.');
    if (state.rescues && state.rescues & (1 << (level - 1))) {
      add(crew ? story.voices[crew].name : 'Civilian transport', 'Escorted to safety.');
    }
    if (level === 6 && state.ferry === 'missing')
      add('Lark • missing', 'No reply. ECHO has kept a space in the convoy.');
    if (level === 6 && state.ferry === 'safe') add('Lark', 'The school ferry made it out of Bastion Fall.');
    if (level === 7 && state.halcyonRepaired) add('Halcyon', 'The crew you escorted at Mira Shoal repaired your hull.');
    if (level === 12 && state.veyra === 'rescued') add('Veyra', 'Your cover gave her time to restart the port drive.');
    if (level === 13 && state.freed)
      add('Leviathan Migration', 'Calves freed from their clamps · ' + surveysFound(state.freed));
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
  if (state.ferry === 'safe') return 'Lark brought the children home.';
  if (surveysFound(state.freed ?? 0) >= 2) return 'The rays followed their calves home.';
  if (state.veyra === 'rescued') return 'Veyra returned on her own engines.';
  if (state.defector) return 'You gave a patrol pilot a way out.';
  if (state.rescues) return 'Transports escorted · ' + surveysFound(state.rescues);
  return 'Kestrel recovered';
}
