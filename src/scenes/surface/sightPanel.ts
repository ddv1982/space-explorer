import type Phaser from 'phaser';
import type { Region } from '@/config/regions';
import type { Sights } from '@/systems/exploration/sights';
import { h } from '@/ui/dom';
import { capture } from './panels';
import { rememberView } from './memories';
import { key } from './key';

export function sightPanel(
  scene: Phaser.Scene,
  sights: Sights,
  region: Region,
  panel: (name: string, ...parts: HTMLElement[]) => void,
  restore: () => void,
  tune: (done: () => void, title: string) => void,
  complete: () => void
) {
  const [, , name, detail] = sights.places[region];
  const finish = () => {
    restore();
    complete();
  };
  const options: HTMLElement[] = region === 0 ? [] : [h('p', {}, detail)];
  if (region === 0) {
    options.push(
      key(
        'Remember view',
        () => {
          rememberView(scene, sights.level);
          finish();
        },
        'ui-btn--primary'
      ),
      capture(scene, name, '', () => sights.record(region))
    );
  } else if (region === 1) {
    if (!(sights.recorded & 2)) options.push(key('Start repair', () => tune(complete, name), 'ui-btn--primary'));
    else options.push(h('p', {}, 'Restored · The change lasts between visits.'));
  } else {
    options.push(
      h('p', {}, 'Travel to your landing site. This shortcut restarts an unfinished circuit.'),
      key('Take shortcut', finish, 'ui-btn--primary')
    );
  }
  panel(name, ...options, key(region === 0 ? 'Back' : 'Keep exploring', restore));
}
