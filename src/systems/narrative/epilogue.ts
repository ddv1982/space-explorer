import { flags } from '@/config/discoveries';
import { story } from '@/config/story/catalog';
import type { Line } from '@/config/story/chapters';
import type { PlayerStateData } from '../playerState/types';
import { finalReply, resolution } from './consequences';

type View = 'cradle' | 'departure' | 'harbour' | 'watch' | 'future' | 'silent' | 'dawn';
export interface Shot {
  view: View;
  label: string;
  text: string;
  voice?: Line;
}

/** Open with a consequence from this flight. A personal reply never replaces that ending. */
export function closingShots(state: PlayerStateData): Shot[] {
  const ending = resolution(state);
  const response = finalReply(state);
  const shots: Shot[] = [];
  function say(view: View, voice: Line, label?: string) {
    const [speaker, text] = story.script[voice];
    shots.push({ view, voice, label: label ?? story.voices[speaker].name, text });
  }
  say('cradle', ending.call, ending.title);
  say('departure', ending.reply, 'Kestrel   /   Open channel');
  const trails = state.fieldwork?.claims ?? [];
  if (trails.length === 14 && trails.every((m) => m & flags.circuit))
    shots.push({
      view: 'harbour',
      label: 'The long way home',
      text: 'Fourteen complete charts. The next ships can find their way home without a forecast.',
    });
  else if (trails.filter((m) => m & flags.wonder).length >= 3)
    shots.push({
      view: 'harbour',
      label: 'The survey crews',
      text: 'The first lights to answer belong to the pilots who followed your trails.',
    });
  if (state.fieldwork?.skills && trails.some((m) => m & flags.station)) say('harbour', 'farEnd');
  else if (state.rescues && state.convoys) say('harbour', 'farEscort');
  switch (ending.id) {
    case 'guardian':
      say('watch', 'stay');
      if (response) say('watch', response);
      shots.push({ view: 'silent', label: 'Six years later', text: ending.last });
      say('future', 'future', 'Lumen Gate   /   Survey flight');
      break;
    case 'signal':
      if (response) say('harbour', response);
      say('silent', 'quiet');
      shots.push({ view: 'silent', label: 'Receiver offline', text: ending.last });
      break;
    case 'dawn':
      say('dawn', 'handoff');
      if (response) say('dawn', response);
      say('dawn', 'heading');
      shots.push({ view: 'dawn', label: 'Lumen Gate   /   Solenne', text: ending.last });
      break;
    case 'home':
      if (state.ferry === 'safe') say('harbour', 'counted');
      if (state.ferry === 'missing') say('harbour', 'silence');
      if (response) say('harbour', response);
      say('harbour', 'harbour');
      shots.push({ view: 'harbour', label: 'Lumen Gate   /   Home orbit', text: ending.last });
  }
  return shots;
}
