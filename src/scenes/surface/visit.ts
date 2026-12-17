import type { Action } from './controls';

export interface Visit {
  mode: 'landing' | 'drive' | 'panel' | 'framing' | 'recall' | 'hidden' | 'film' | 'show';
  hour: number;
}

// Resolve a single intent before dispatch. A skip that finishes a landing
// must never also pause the newly active driving controls.
export function resolveVisitAction(mode: Visit['mode'], action: Action) {
  const skip = action === 'skip' || action === 'pause';
  switch (mode) {
    case 'show':
      return skip ? 'endShow' : undefined;
    case 'landing':
    case 'recall':
      if (action === 'pause' || action === 'photo') return 'toggleFlight';
      if (action === 'skip') return mode === 'landing' ? 'land' : 'finish';
      return;
    case 'film':
      return skip ? 'finish' : undefined;
    case 'hidden':
      return 'restore';
    case 'panel':
    case 'framing':
      return action === 'pause' ? 'restore' : undefined;
    case 'drive':
      return action === 'skip' ? undefined : action;
  }
}
