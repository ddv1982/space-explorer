import { createStoredPreference } from '@/storage/storedPreference';
import type { Journey } from '@/systems/exploration/journey';
import { regionAt } from '@/systems/exploration/survey';
import Phaser from 'phaser';
import { h } from '@/ui/dom';
import type { controls } from './controls';
import { key } from './key';

export function showPanel(hud: ReturnType<typeof controls>, name: string, parts: HTMLElement[]) {
  hud.clear();
  hud.bar.inert = true;
  hud.modal.hidden = false;
  const card = h(
    'section',
    {
      role: 'dialog',
      'aria-label': name,
      'aria-modal': 'true',
      tabIndex: -1,
      className: 'ui-panel ui-sheet field__panel',
    },
    h('div', { className: 'ui-frame', 'aria-hidden': 'true' }),
    h('h2', { className: 'ui-heading' }, name),
    ...parts
  );
  hud.modal.replaceChildren(card);
  card.focus({ preventScroll: true });
}

export function postcard(scene: Phaser.Scene, planet: string, light: () => void, hide: () => void, back: () => void) {
  return [
    h('p', {}, 'Change the light or hide the controls to frame a photo. Tap the view or press Esc to return.'),
    capture(scene, planet),
    key('Change light', light),
    key('Hide controls', hide),
    key('Back', back),
  ];
}

export const bearings = createStoredPreference('space-explorer.bearings.v1', (value) => value !== false);
export function pauseOptions(
  hud: ReturnType<typeof controls>,
  journey: Journey,
  restored: boolean,
  inPass: boolean,
  restore: () => void,
  takePass: () => void
) {
  const { rover } = journey;
  return [
    h(
      'p',
      {},
      'A/D or arrows to move, S to brake, Space to boost, E to scan. ' +
        (rover.world.vehicle === 'Flight' ? 'W climbs and S descends. ' : '') +
        'T changes time, P opens the camera. Rest to hide controls, tap to wake.'
    ),
    h(
      'p',
      {},
      'Landing lights  ' +
        (journey.home < 0 ? '◀ ' : '▶ ') +
        Math.round(Math.abs(journey.home) / 10) +
        ' m · Watch for twin lamps to enter ' +
        journey.plan.name +
        '.'
    ),
    key('Resume', restore, 'ui-btn--primary'),
    key(journey.wideView ? 'Standard camera' : 'Wide camera', () => {
      journey.wideView = !journey.wideView;
      restore();
    }),
    key(hud.nav.hidden ? 'Show bearings' : 'Hide bearings', () => {
      bearings.set(!!hud.nav.hidden);
      hud.nav.hidden = !hud.nav.hidden;
      restore();
    }),
    ...(!journey.onTrail && restored
      ? [
          key(
            inPass ? 'Leave pass' : regionAt(rover.x) === 2 ? 'Return through the pass' : 'Take the hidden pass',
            takePass
          ),
        ]
      : []),
  ];
}

export function capture(scene: Phaser.Scene, planet: string, style = 'ui-btn--primary') {
  return key(
    'Save PNG',
    () => {
      scene.game.events.once(Phaser.Core.Events.POST_RENDER, () => {
        scene.game.canvas.toBlob((blob) => {
          if (!blob) return;
          const url = URL.createObjectURL(blob);
          h('a', { href: url, download: planet + '.png' }).click();
          window.setTimeout(() => URL.revokeObjectURL(url), 10000);
        });
      });
    },
    style
  );
}
