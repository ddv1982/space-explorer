import { discoveryLedger } from '@/systems/exploration/discoveryLedger';
import type { SurveyTools } from '@/systems/exploration/surveyTools';
import type { Atlas } from '@/config/atlas';
import { getPlayerState, type PlayerStateRegistry } from '@/systems/PlayerState';
import { h } from '@/ui/dom';

export function fieldLog(
  registry: PlayerStateRegistry,
  run: boolean,
  snapshot: Atlas,
  tools: SurveyTools,
  open: () => void
) {
  const points = h('small', {}, run ? getPlayerState(registry).score.toLocaleString('en-US') + ' pts' : 'Free flight');
  const score = h(
    'button',
    {
      type: 'button',
      className: 'field__score',
      onclick: open,
      'aria-label': 'Explorer’s Journal',
      'aria-keyshortcuts': 'J',
    },
    h('strong', {}, 'Journal ›', h('kbd', { 'aria-hidden': 'true' }, 'J')),
    points
  );
  const log = discoveryLedger(registry, tools, snapshot, run, (value) => {
    points.textContent = value.toLocaleString('en-US') + ' pts';
  });
  return { score, log };
}
