import { getLevelConfig } from '@/config/LevelsConfig';
import { resolveHarmonicContext } from '@/systems/audio/procedural/harmony';
import { site } from '@/config/discoveries';
import { radioSetting } from '@/config/story/chapters';
import { audioManager } from '@/systems/AudioManager';
import type { SurveyTools } from '@/systems/exploration/surveyTools';
import { h } from '@/ui/dom';
import type { fieldLog } from './fieldLog';
import type { createFieldMenus } from './fieldMenus';
import type { notices } from './notices';
import { key } from './key';

type Log = ReturnType<typeof fieldLog>;

// Select equipment before committing to departure. Cancelling leaves the
// current route, trail and Homecoming claim untouched.
export function requestDeparture(
  boarding: boolean,
  log: Log,
  menus: ReturnType<typeof createFieldMenus>,
  depart: () => void
) {
  const choices = log.choices(depart);
  if (!choices.length) return depart();
  menus.panel(
    'Next sector',
    h('p', {}, 'Equip one bonus for the next mission.'),
    ...choices,
    key(boarding ? 'Board without changing' : 'Recall without changing', depart),
    key('Keep exploring', menus.restore)
  );
}

export function homecoming(
  kit: SurveyTools,
  log: Log,
  messages: ReturnType<typeof notices>,
  ship: string,
  still: boolean
) {
  const { rover, lapped } = kit.journey;
  rover.relocate(rover.landing);
  const award = log.recover(site.homecoming);
  messages.note(
    ship + ' · Welcome back',
    (lapped ? 'Full circuit logged. ' : '') + 'Survey data aboard.' + (award ? '  ' + award : ''),
    2.6
  );
  // A short answer to the opening theme, in the local mode.
  const stage = getLevelConfig(kit.level).music.stage;
  const { keyToneHz } = resolveHarmonicContext(stage, 0);
  [-5, 2, 4, -1, 0].forEach((note, i) =>
    audioManager.playDiscoveryNote(12 * Math.log2(keyToneHz(note) / stage.rootHz), i === 4 ? 0.42 : 0.31, i * 0.36)
  );
  if (log.takeCompletion()) return award;
  if (!still && radioSetting.get() !== 'off') messages.speak('trailBoard');
}
