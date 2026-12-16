import { createStoredPreference } from '@/storage/storedPreference';
import { pin, type SurveyTools } from '@/systems/exploration/surveyTools';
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
  // Enter activates the focused choice. Leave focus on the panel for
  // pointer users so opening a panel never scrolls past its instructions.
  const first = touchControls() ? null : card.querySelector<HTMLButtonElement>('button:enabled');
  (first ?? card).focus({ preventScroll: true });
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

// Migrate the original bearing preference when the pilot first sets the HUD mode.
const legacy = createStoredPreference('space-explorer.bearings.v1', (v) => v !== false);
const immersive = createStoredPreference('space-explorer.immersive.v1', (v) => v === true || !legacy.get());
export const touchControls = () => window.matchMedia('(pointer:coarse)').matches;
export function isImmersive() {
  return immersive.get();
}
export function setImmersive(value: boolean) {
  if (!legacy.get()) legacy.set(true);
  immersive.set(value);
}
export function syncHud(hud: ReturnType<typeof controls>, tools: SurveyTools) {
  // A pin reveals guidance only until cleared or recovered.
  const hidden = isImmersive() && tools.pin === undefined && tools.sights.tracked === undefined;
  if (hud.nav.hidden !== hidden) {
    hud.nav.hidden = hidden;
    hud.bar.toggleAttribute('data-immersive', hidden);
  }
}
export function pauseOptions(
  hud: ReturnType<typeof controls>,
  tools: SurveyTools,
  restored: boolean,
  inPass: boolean,
  restore: () => void,
  takePass: () => void
) {
  const { journey } = tools;
  const { rover } = journey;
  return [
    h(
      'p',
      {},
      touchControls()
        ? 'Hold the arrows to move. Tap the action to interact or hold to sweep. Tap the clock to change time.'
        : 'A/D or arrows move, S brakes, Space boosts. Tap E for the shown action. Hold E to sweep. In menus, Tab selects and Enter confirms. J opens the Journal. ' +
            (rover.world.vehicle === 'Flight' ? 'W climbs and S descends. ' : '') +
            'T changes time, P opens the camera. Rest to hide controls, tap to wake.'
    ),
    h(
      'p',
      {},
      'Landing lights  ' +
        (journey.home < 0 ? '◀ ' : '▶ ') +
        Math.round(Math.abs(journey.home) / 10) +
        (journey.onTrail
          ? ' m · Exit trail' + (touchControls() ? '' : ' (X)') + ' returns to the main route.'
          : journey.atLaunch
            ? ' m · Side trail' +
              (touchControls() ? '' : ' (X)') +
              ' goes straight to ' +
              journey.plan.name +
              '. Return to your ship to start a full lap.'
            : ' m · Choose Enter trail at the twin lamps for ' + journey.plan.name + '.')
    ),
    key('Resume', restore, 'ui-btn--primary'),
    key(journey.wideView ? 'Standard camera' : 'Wide camera', () => {
      journey.wideView = !journey.wideView;
      restore();
    }),
    key(
      tools.pin !== undefined || tools.sights.tracked !== undefined
        ? 'Clear bearing'
        : hud.nav.hidden
          ? 'Show bearings'
          : 'Hide bearings',
      () => {
        if (tools.sights.tracked !== undefined) tools.sights.tracked = undefined;
        else if (tools.pin !== undefined) pin(tools.level);
        else setImmersive(!hud.nav.hidden);
        syncHud(hud, tools);
        restore();
      }
    ),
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

export function capture(scene: Phaser.Scene, planet: string, style = 'ui-btn--primary', saved?: () => void) {
  return key(
    'Save PNG',
    () => {
      scene.game.events.once(Phaser.Core.Events.POST_RENDER, () => {
        scene.game.canvas.toBlob((blob) => {
          if (!blob) return;
          const url = URL.createObjectURL(blob);
          h('a', { href: url, download: planet + '.png' }).click();
          saved?.();
          window.setTimeout(() => URL.revokeObjectURL(url), 10000);
        });
      });
    },
    style
  );
}
