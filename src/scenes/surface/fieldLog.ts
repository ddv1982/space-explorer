import type Phaser from 'phaser';
import { getPlayerState, updatePlayerState, setRunSummary } from '@/systems/PlayerState';
import { claim, equipment, type Equipment, surfacePoints } from '@/systems/exploration/rewards';
import { isLastLevel } from '@/config/LevelsConfig';
import { site } from '@/config/discoveries';
import { charted, chartRegion, logRegion, type Atlas } from '@/config/atlas';
import { surfaces } from '@/config/surfaces';
import { key } from './key';
import { h } from '@/ui/dom';

export function fieldLog(scene: Phaser.Scene, level: number, run: boolean, snapshot: Atlas) {
  const registry = scene.registry;
  let journal = snapshot.all[level - 1];
  let mask = run ? (getPlayerState(registry).fieldwork?.claims[level - 1] ?? 0) : journal;
  let ports = snapshot.ports[level - 1] | charted(mask);
  const score = h('div', { className: 'field__score', role: 'status' });
  function display() {
    score.replaceChildren(
      h('strong', {}, run ? getPlayerState(registry).score.toLocaleString('en-US') + ' PTS' : 'ATLAS'),
      h('small', {}, run ? 'Survey ' + surfacePoints(mask) : 'Free flight')
    );
  }
  display();
  return {
    score,
    book: snapshot.book,
    get mask() {
      return mask;
    },
    get journal() {
      return journal;
    },
    visit(region: number) {
      if (ports & (1 << region)) return false;
      ports |= 1 << region;
      chartRegion(level, region);
      return true;
    },
    recover(index: number) {
      if (!(journal & (1 << index))) {
        logRegion(level, index);
        journal |= 1 << index;
        if (index < site.station) snapshot.book[level - 1] |= 1 << index;
      }
      if (!run) {
        mask = journal;
        return '';
      }
      const reward = claim(getPlayerState(registry), index);
      if (!reward) return '';
      updatePlayerState(registry, { score: reward.score, fieldwork: reward.fieldwork });
      setRunSummary(registry, { finalScore: reward.score });
      mask = reward.fieldwork.claims[level - 1];
      const gain = '+' + reward.points + ' pts' + (reward.credits ? ' · +100 credits' : '');
      display();
      return gain;
    },
    choices(leave: () => void) {
      const result: HTMLButtonElement[] = [];
      if (!run || isLastLevel(level)) return result;
      const items: Equipment[] = [...surfaces[level - 1].samples, 'Barrier', 'Escort', 'Prism'];
      items.forEach((item, i) => {
        if (!(mask & (1 << (site.sampleA + i)))) return;
        const button = key(
          '',
          () => {
            const { fieldwork } = getPlayerState(registry);
            if (fieldwork)
              updatePlayerState(registry, {
                fieldwork: { claims: fieldwork.claims, kit: { sector: level + 1, item } },
              });
            leave();
          },
          'field__kit'
        );
        button.append(h('strong', {}, item), h('span', {}, equipment[item]));
        result.push(button);
      });
      return result;
    },
  };
}
