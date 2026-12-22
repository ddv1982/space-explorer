import { story } from '@/config/story/catalog';
import type { Line } from '@/config/story/chapters';
import type { Ending } from '@/config/story/memory';
import type { PlayerStateData } from '../playerState/types';
import type { Voyage } from '../expedition/modes';
import { allied, rescued } from './consequences';

// Leave time to recognise the speaker, then read at roughly 14 characters per second.
export function captionMs(line: Line) {
  return Math.max(5000, story.recordings[line][1] + 2000, 1100 + story.script[line][1].length * 70);
}

const remembered: Record<Ending, Line> = {
  guardian: 'againStay',
  home: 'againHome',
  signal: 'againCut',
  dawn: 'againDawn',
};

export function openingCall(level: number, chapter: { call: Line; reprise: Line }, voyage?: Voyage): Line {
  if (voyage?.mode !== 'plus') return chapter.call;
  const memory = voyage.memory;
  if (memory) {
    if (level === 1) return remembered[memory.ending];
    if (level === 6 && memory.ferry) return memory.ferry === 'safe' ? 'againSaved' : 'againLark';
  }
  return chapter.reprise;
}

/** Resolve once, before the film computes its cuts from the lengths of the actual takes. */
export function chapterLines(lines: readonly Line[], state: PlayerStateData): readonly Line[] {
  const trust = allied(state.rescues ?? 0, state.truce);
  switch (state.level) {
    case 4:
      return lines.map((id) => {
        if (id !== 'patrol') return id;
        if (state.truce) return 'mercy';
        return trust ? 'escort' : id;
      });
    case 7: {
      const voices: Line[] = [];
      if (rescued(state.rescues ?? 0, 6)) {
        if (state.ferry === 'safe') voices.push('changed');
        if (rescued(state.rescues ?? 0, 2)) voices.push('lift', 'ward');
      }
      return [...voices, ...lines];
    }
    case 10:
      return state.korven === 'ally' ? ['thanks', 'remember', ...lines] : lines;
    case 12: {
      const memory =
        state.ferry === 'safe'
          ? 'larkMemory'
          : state.ferry === 'missing'
            ? 'missingMemory'
            : state.rescues
              ? 'crewMemory'
              : 'film12_7';
      return [...lines.map<Line>((id) => (id === 'film12_7' ? memory : id)), trust ? 'earned' : 'disputed'];
    }
    default:
      return lines;
  }
}

/** Extra voices from earlier choices share the opening shot, so every later shot keeps its own line. */
export const filmBeat = (beat: number, lead: number) => (beat < lead + 1 ? beat / (lead + 1) : beat - lead);
