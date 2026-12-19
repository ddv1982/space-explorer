import { network } from '@/config/discoveries';
import { hasSurvey, surveyBit, surveysFound } from '@/config/expedition';
import { getTotalLevels } from '@/config/LevelsConfig';
import type { PlayerStateData } from '../PlayerState';

import type { Ending } from '@/config/story/memory';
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
// A saved crew can answer the next convoy, once per sector attempt.
export function returningCrew({ level, rescues = 0, ferry }: Pick<PlayerStateData, 'level' | 'rescues' | 'ferry'>) {
  if (level === 6) return rescued(rescues, 5) ? 'PEREGRINE' : rescued(rescues, 2) ? 'HALCYON' : undefined;
  if (level === 9) return ferry === 'safe' ? 'LARK' : rescued(rescues, 6) ? 'MERIDIAN' : undefined;
  if (level === 14 && rescued(rescues, 9)) return 'ORISON';
}
export function stationReply(mask = 0) {
  if (rescued(mask, 9)) return 'Orison · Your beacon came through. We’re bringing the fleet in.';
  if (rescued(mask, 6)) return 'Meridian · We can see your lights from orbit. We’re clear.';
  if (rescued(mask, 5)) return 'Peregrine · We’re following your signal through the storm.';
  if (rescued(mask, 2)) return 'Halcyon · We’ve got your signal. The ward is watching.';
  return 'Station online. The weather is clearing.';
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
type History = Pick<
  PlayerStateData,
  'rescues' | 'passages' | 'freed' | 'truce' | 'veyra' | 'korven' | 'ferry' | 'fieldwork'
>;
export function allied(rescues: number, truce = false) {
  return surveysFound(rescues) + Number(truce) >= 2;
}
// Only this flight's repairs count. A relay and a weather station on the
// same planet still give the fleet a single point on the network.
function routeHistory(state: History) {
  const stations = state.fieldwork?.claims.filter((mask) => mask & network).length ?? 0;
  let fold = false;
  for (let sector = 1; sector < getTotalLevels(); sector++) {
    if (hasSurvey(state.passages ?? 0, surveyBit(sector, 2))) {
      fold = true;
      break;
    }
  }
  const fleet =
    surveysFound(state.rescues ?? 0) +
    Number(!!state.truce) +
    Number(state.korven === 'ally') +
    Number(state.ferry === 'safe');
  return { network: stations >= 3, fold, fleet, family: surveysFound(state.freed ?? 0) >= 2 };
}

const finales = {
  home: {
    title: 'Homecoming',
    reply: 'home',
    last: 'Every window in the harbour lights up.',
  },
  guardian: {
    title: 'The Guardian',
    reply: 'guardian',
    last: 'The next lost ship hears your voice.',
  },
  signal: {
    title: 'The Last Signal',
    reply: 'signal',
    last: 'For the first time, tomorrow is quiet.',
  },
  dawn: {
    title: 'Eternal Dawn',
    reply: 'dawn',
    last: 'Two worlds wake under the same dawn.',
  },
} as const;

// Final contacts provide memories and points. No last-minute signal or
// menu overrides the network, family and crew the pilot brought here.
export function resolution(state: History) {
  const { network, fold, fleet, family } = routeHistory(state);
  let id: Ending = 'home';
  let call: Line = 'harbourCall';
  if (family) {
    if (fleet >= 2 && (network || fold)) {
      id = 'dawn';
      call = network ? 'lightCall' : 'chorusCall';
    } else {
      id = 'signal';
      call = 'releaseCall';
    }
  } else if (network || (fold && (state.veyra === 'rescued' || state.veyra === 'towed'))) {
    id = 'guardian';
    call = network ? 'stationCall' : 'keeperCall';
  }
  return { id, call, ...finales[id] };
}
