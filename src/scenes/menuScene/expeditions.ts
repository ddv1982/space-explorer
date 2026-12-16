import { campaignCleared } from '@/config/expedition';
import { expeditionBest } from '@/systems/expedition/records';
import { dailyStart, modeNames, utcDay, type Mode } from '@/systems/expedition/modes';
import { getLevelConfig } from '@/config/LevelsConfig';
import { difficultyNames, getGameplayDifficultyTier } from '@/config/gameplayDifficulty';
import { h } from '@/ui/dom';

export function expeditions(onLaunch: (mode: Mode, seed?: number) => void, close: () => void) {
  const open = campaignCleared.get() || campaignCleared.reload();
  function flight(mode: Mode, number: string, caption: string, description: string) {
    const locked = mode === 'plus' && !open;
    const route = h('small', {}, caption);
    const score = h('span', { className: 'flight-option__score' });
    const button = h(
      'button',
      { className: 'ui-btn flight-option', type: 'button', disabled: locked, 'aria-label': modeNames[mode] },
      h('span', { className: 'flight-option__index' }, number),
      h('span', {}, h('strong', {}, modeNames[mode]), route, h('span', {}, description)),
      score
    );
    function refresh() {
      const day = utcDay();
      if (mode === 'daily') {
        const start = dailyStart(day);
        route.textContent = `${getLevelConfig(start).planetName} → ${getLevelConfig(start + 2).planetName}`;
      }
      const { best } = expeditionBest({ mode, leg: 1, seed: day });
      score.textContent = locked ? 'LOCKED' : best ? 'BEST ' + best.toLocaleString('en-US') : 'FLY  ›';
      return day;
    }
    refresh();
    if (mode === 'daily') button.onfocus = button.onpointerenter = refresh;
    button.onclick = () => onLaunch(mode, mode === 'daily' ? refresh() : undefined);
    return button;
  }
  const back = h('button', { type: 'button', className: 'ui-btn' }, 'Back');
  back.onclick = close;
  return h(
    'section',
    {
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': 'Expeditions',
      tabIndex: -1,
      className: 'ui-panel flight-board',
    },
    h('div', { className: 'ui-frame', 'aria-hidden': 'true' }),
    h(
      'p',
      { className: 'flight-board__rank' },
      `FLIGHT LOG    /    ${difficultyNames[getGameplayDifficultyTier()].toUpperCase()}`
    ),
    h('h2', { className: 'ui-heading' }, 'Expeditions'),
    flight('daily', '01', '', 'Three sectors. Same ship and route for everyone. Changes at midnight UTC.'),
    flight(
      'frontier',
      '02',
      'Survival · continuous flight',
      'Two hull points repaired at each stop. Your last life ends the run.'
    ),
    flight(
      'plus',
      '03',
      'Gilded hull · remixed campaign',
      open
        ? 'Launch with Surge Core under ionized skies. Face veterans and faster boss rotations.'
        : 'Bring Kestrel home in the campaign to unlock.'
    ),
    h('p', {}, 'Daily and Frontier are single runs. New Game+ uses manual saves. Your campaign autosave stays safe.'),
    back
  );
}
