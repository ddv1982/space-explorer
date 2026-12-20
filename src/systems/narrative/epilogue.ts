import { flags, network } from '@/config/discoveries';
import { EXPEDITION, hasSurvey, surveyBit, surveysFound } from '@/config/expedition';
import { getLevelConfig } from '@/config/LevelsConfig';
import { story } from '@/config/story/catalog';
import type { Line } from '@/config/story/chapters';
import type { PlayerStateData } from '../playerState/types';
import { finalReply, rescued, resolution } from './consequences';

type View =
  'cradle' | 'departure' | 'harbour' | 'watch' | 'future' | 'silent' | 'dawn' | 'warning' | 'shore' | 'origin';
export interface Shot {
  view: View;
  label: string;
  text: string;
  voice?: Line;
  level?: number;
  wildlife?: boolean;
}

// Each of these is a second sighting. Keep the first encounter in the Journal.
const sightings = [
  'The swallow has a nest now. Two small beaks peek through the spray.',
  'The calf has caught up. Now she waits for her mother.',
  'Your kite circles the warm glass. Another shadow joins it.',
  'The swift still comes back to the same gear. This time there are two.',
  'The smallest light in the reef is leading the whole school.',
  'The little diver has found a new shelter under a parked wing.',
  'Three notes from a passing engine. Two pairs of wings finish the tune.',
  'The owl flies out of the eclipse with a smaller shadow at its side.',
  'A flash of gold. The skaters are racing the first ship out.',
  'The tern dives up. For a moment the sky is full of them.',
  'Where the glider shook out its wings, a forest is taking root.',
  'Two small fins turn towards the sunset. Their reflections get there first.',
  'The young ray banks. This time her mother follows.',
  'One last pair of wings keeps pace until the ships fade into the sun.',
];

function rescue(state: PlayerStateData): [number, string, string] | undefined {
  const mask = state.rescues ?? 0;
  if (state.ferry === 'safe')
    return [
      6,
      'Lark',
      state.voyage?.memory?.ferry === 'missing'
        ? 'Last time the school radio fell silent. This time everyone talks at once.'
        : 'The children you brought out are teaching the pilot their song.',
    ];
  if (state.ferry === 'missing') return [6, 'Lark', 'Every night the teacher checks the radio before locking up.'];
  if (state.veyra === 'towed')
    return [12, 'Peregrine', 'The crew you saved towed Veyra in. She’s helping them fix the tug.'];
  if (rescued(mask, 2)) return [2, 'Halcyon', 'The patients you kept safe crowd the windows to watch you pass.'];
  if (rescued(mask, 5)) return [5, 'Peregrine', 'The crew you saved has a workshop now. Your name is over the door.'];
  if (rescued(mask, 6))
    return [6, 'Meridian', 'The ship that could only turn left draws a perfect circle to the right.'];
  if (rescued(mask, 9)) return [9, 'Orison', 'The frigate you escorted is flying back for the next convoy.'];
  if (mask && state.convoys) return [32 - Math.clz32(mask), 'Rescue flight', story.script.farEscort[1]];
}

function returns(state: PlayerStateData) {
  const visits: (Shot & { level: number })[] = [];
  const claims = state.fieldwork?.claims ?? [];
  function remember(level: number, title: string, text: string) {
    const label = getLevelConfig(level).planetName + '   /   ' + title;
    visits.push({ view: 'shore', level, label, text, wildlife: !!(claims[level - 1] & flags.wildlife) });
  }
  const crew = rescue(state);
  if (crew) remember(...crew);
  // Prefer a studied animal, then the places with the most discoveries.
  const places = claims.map((mask, i) => ({ mask, i })).sort((a, b) => surveysFound(b.mask) - surveysFound(a.mask));
  for (const kind of [flags.wildlife, flags.wonder, network, -1]) {
    if (visits.length >= 2) break;
    const place = places.find(({ mask, i }) => mask & kind && !visits.some((v) => v.level === i + 1));
    if (!place) continue;
    const { i } = place;
    const { species, name } = story.harbour.shores[i];
    if (kind === flags.wildlife) remember(i + 1, species, sightings[i]);
    else if (kind === flags.wonder)
      remember(i + 1, name, 'The next survey crew follows your tracks all the way through.');
    else if (kind === network)
      remember(i + 1, 'Night shift', 'A ferry comes in through the fog, guided by the light you repaired.');
    else remember(i + 1, 'Survey log', 'A new map hangs in the hangar. Your landing marks the first stop.');
  }
  if (!visits.length) {
    const sites = EXPEDITION.map(({ sites }, i) =>
      sites.find((_, j) => hasSurvey(state.surveys ?? 0, surveyBit(i + 1, j)))
    );
    const i = sites.findIndex(Boolean);
    if (i >= 0)
      remember(i + 1, sites[i]!.name, 'Your survey made the new charts. Even the training flights come here now.');
  }
  return visits.sort((a, b) => b.level - a.level);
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
  shots.push({
    view: 'warning',
    label: 'Kestrel   /   Outgoing',
    text: 'Elara sends a warning six days back through the gate. You know the words.',
  });
  say('origin', 'launch5', 'Lumen Gate   /   The call you answered');
  shots.push(...returns(state));
  const trails = state.fieldwork?.claims ?? [];
  if (trails.length === 14 && trails.every((m) => m & flags.circuit)) shots.push(story.harbour.charts);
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
