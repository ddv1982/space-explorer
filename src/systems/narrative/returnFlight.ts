import { flags, network } from '@/config/discoveries';
import { surveysFound } from '@/config/expedition';
import type { Line, Voice } from '@/config/story/chapters';
import type { PlayerStateData } from '../playerState/types';
import { rescued } from './consequences';

// Interpret this flight's existing history. No second journal and no new ending flags.
export function returnFlight(state: PlayerStateData) {
  const crews = state.rescues ?? 0;
  const ferry = state.ferry === 'safe';
  const meridian = rescued(crews, 6);
  const veyra = state.veyra === 'rescued' || state.veyra === 'towed';
  const korven = state.korven === 'ally';
  const family = surveysFound(state.freed ?? 0) >= 2;
  const voices: Voice[] = ['echo'];
  if (ferry) voices.push('pilot');
  if (meridian) voices.push('meridian');
  if (rescued(crews, 2)) voices.push('halcyon');
  if (rescued(crews, 9)) voices.push('orison');
  if (veyra) voices.push('veyra');
  if (korven) voices.push('korven');
  if (family) voices.push('elara');
  const opening: Line = ferry ? (meridian ? 'guided' : 'counted') : state.ferry === 'missing' ? 'heldOpen' : 'leadHome';
  const lights = state.fieldwork?.claims.filter((mask) => mask & network).length ?? 0;
  const guides = state.fieldwork?.claims.filter((mask) => mask & flags.wonder).length ?? 0;
  const count = Math.min(512, 48 + guides * 8 + surveysFound(crews) * 32 + lights * 14 + 32 * (voices.length - 1));
  return { guides, ferry, meridian, veyra, korven, family, opening, voices, count };
}
