import { getLevelConfig, getTotalLevels } from '@/config/LevelsConfig';
import { h } from './dom';

export function chartPlanet(level: number) {
  const icon = h('span', { className: 'chart-planet', 'aria-hidden': 'true' });
  icon.style.backgroundPositionY = `${(100 * (level - 1)) / (getTotalLevels() - 1)}%`;
  return icon;
}

/** The same west-to-east chart at launch and at every port. */
export function starChart(arrived: number) {
  const chart = h('ol', { className: 'star-chart', 'aria-label': 'Flight path' });
  const count = getTotalLevels();
  for (let level = 1; level <= count; level++) {
    const name = getLevelConfig(level).planetName;
    const icon = chartPlanet(level);
    const node = h('li', { 'aria-label': name, 'aria-current': level === arrived ? 'step' : undefined }, icon);
    node.toggleAttribute('data-visited', level <= arrived);
    node.toggleAttribute('data-next', level === arrived + 1);
    chart.append(node);
  }
  return chart;
}
