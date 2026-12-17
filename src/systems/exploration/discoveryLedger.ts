import type { SurveyTools } from './surveyTools';
import { getPlayerState, updatePlayerState, setRunSummary, type PlayerStateRegistry } from '../PlayerState';
import { claim, type Bonus, type Equipment } from './rewards';
import { isLastLevel } from '@/config/LevelsConfig';
import { site, network } from '@/config/discoveries';
import { charted, chartRegion, chapter, memory, saveMemory, logRegion, type Atlas } from '@/config/atlas';
import { surfaces } from '@/config/surfaces';

// Permanent discoveries and score claims have different lifetimes. Free
// exploration updates the book without ever committing campaign rewards.
export function discoveryLedger(
  registry: PlayerStateRegistry,
  tools: SurveyTools,
  snapshot: Atlas,
  run: boolean,
  onScore: (value: number) => void
) {
  const { level } = tools;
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
  function award(index: number | Bonus) {
    if (!run) return '';
    const reward = claim(getPlayerState(registry), index);
    if (!reward) return '';
    updatePlayerState(registry, { score: reward.score, fieldwork: reward.fieldwork });
    setRunSummary(registry, { finalScore: reward.score });
    mask = reward.fieldwork.claims[level - 1];
    const gain = '+' + reward.points + ' pts' + (reward.credits ? ' · +100 credits' : '');
    onScore(reward.score);
    return gain;
  }
  return {
    award,
    networkCount:
      surfaces[i].event === 'dawn'
        ? (run ? (getPlayerState(registry).fieldwork?.claims ?? []) : snapshot.all).filter((m) => m & network).length
        : 0,
    remember: record,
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
    equipment() {
      if (!run || isLastLevel(level)) return [];
      const items: Equipment[] = [...surfaces[i].samples, 'Barrier', 'Escort', 'Prism'];
      const freight = level === 5 && (getPlayerState(registry).rescues ?? 0) & (1 << i);
      return items.filter((item, index) => (item === 'Barrier' && freight) || mask & (1 << (site.sampleA + index)));
    },
    equip(item: Equipment) {
      const { fieldwork } = getPlayerState(registry);
      updatePlayerState(registry, {
        fieldwork: { ...(fieldwork ?? { claims: [], classic: 0 }), kit: { sector: level + 1, item } },
      });
    },
  };
}
