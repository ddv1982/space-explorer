import type { SurveyTools } from '@/systems/exploration/surveyTools';
import type Phaser from 'phaser';
import { getPlayerState, updatePlayerState, setRunSummary } from '@/systems/PlayerState';
import { claim, equipment, type Bonus, type Equipment } from '@/systems/exploration/rewards';
import { isLastLevel } from '@/config/LevelsConfig';
import { site } from '@/config/discoveries';
import { charted, chartRegion, chapter, memory, saveMemory, logRegion, type Atlas } from '@/config/atlas';
import { surfaces } from '@/config/surfaces';
import { key } from './key';
import { h } from '@/ui/dom';

export function fieldLog(
  scene: Phaser.Scene,
  level: number,
  run: boolean,
  snapshot: Atlas,
  tools: SurveyTools,
  open: () => void
) {
  const registry = scene.registry;
  const i = level - 1;
  let journal = snapshot.all[i];
  let mask = run ? (getPlayerState(registry).fieldwork?.claims[level - 1] ?? 0) : journal;
  let ports = snapshot.ports[i] | charted(mask);
  let completed = false;
  function refresh() {
    const before = snapshot.chapters[i];
    const current = chapter(journal, snapshot.history[i]);
    snapshot.chapters[i] = current;
    if (!before.complete && current.complete) {
      completed = true;
      tools.completed = snapshot.completed;
    }
  }
  function record(bits: number) {
    if ((snapshot.history[i] & bits) === bits) return;
    snapshot.history[i] |= bits;
    saveMemory(level, snapshot.history[i]);
    refresh();
  }
  const score = h('button', {
    type: 'button',
    className: 'field__score',
    onclick: open,
    'aria-label': 'Explorer’s Journal',
    'aria-keyshortcuts': 'J',
  });
  function display() {
    score.replaceChildren(
      h('strong', {}, 'Journal ›', h('kbd', { 'aria-hidden': 'true' }, 'J')),
      h('small', {}, run ? getPlayerState(registry).score.toLocaleString('en-US') + ' pts' : 'Free flight')
    );
  }
  function award(index: number | Bonus) {
    if (!run) return '';
    const reward = claim(getPlayerState(registry), index);
    if (!reward) return '';
    updatePlayerState(registry, { score: reward.score, fieldwork: reward.fieldwork });
    setRunSummary(registry, { finalScore: reward.score });
    mask = reward.fieldwork.claims[level - 1];
    const gain = '+' + reward.points + ' pts' + (reward.credits ? ' · +100 credits' : '');
    display();
    return gain;
  }
  display();
  return {
    award,
    remember: record,
    score,
    arrive: () => record(memory.landed),
    record(bits: number) {
      record(bits);
      award('stories');
    },
    takeCompletion() {
      const fresh = completed;
      completed = false;
      return fresh;
    },
    book: snapshot.book,
    get mask() {
      return mask;
    },
    get journal() {
      return journal;
    },
    visit(region: number) {
      if (ports & (1 << region)) return;
      ports |= 1 << region;
      snapshot.ports[i] = ports;
      chartRegion(level, region);
    },
    recover(index: number) {
      tools.recover(index);
      if (!(journal & (1 << index))) {
        logRegion(level, index);
        journal |= 1 << index;
        snapshot.all[i] = journal;
        refresh();
        if (index < site.station) snapshot.book[i] |= 1 << index;
      }
      if (!run) {
        mask = journal;
        return '';
      }
      return award(index);
    },
    choices(leave: () => void) {
      const result: HTMLButtonElement[] = [];
      if (!run || isLastLevel(level)) return result;
      const items: Equipment[] = [...surfaces[level - 1].samples, 'Barrier', 'Escort', 'Prism'];
      items.forEach((item, i) => {
        const freight =
          level === 5 && item === 'Barrier' && (getPlayerState(registry).rescues ?? 0) & (1 << (level - 1));
        if (!freight && !(mask & (1 << (site.sampleA + i)))) return;
        const button = key(
          '',
          () => {
            const { fieldwork } = getPlayerState(registry);
            updatePlayerState(registry, {
              fieldwork: { ...(fieldwork ?? { claims: [], classic: 0 }), kit: { sector: level + 1, item } },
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
