import { getLevelConfig, getTotalLevels } from '@/config/LevelsConfig';
import { getPlanetPortraitUrl } from '@/scenes/planetIntermission/planetPortraits';
import { h } from './dom';

/** The same west-to-east chart at launch and at every port. */
export function starChart(arrived: number) {
  const chart = h('ol', { className: 'star-chart', 'aria-label': 'Flight path' });
  for (let level = 1; level <= getTotalLevels(); level++) {
    const name = getLevelConfig(level).planetName;
    const node = h(
      'li',
      { 'aria-label': name, 'aria-current': level === arrived ? 'step' : undefined },
      h('img', { src: getPlanetPortraitUrl(level), alt: '' })
    );
    node.toggleAttribute('data-visited', level <= arrived);
    node.toggleAttribute('data-next', level === arrived + 1);
    chart.append(node);
  }
  return chart;
}
