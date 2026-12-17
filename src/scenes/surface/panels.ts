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
  takePass: () => void,
  journal: () => void,
  recall: () => void
) {
  const { journey } = tools;
  const { rover } = journey;
  const touch = touchControls();
  const vehicle = rover.world.vehicle;
  const flying = vehicle === 'Flight';
  const bearing = journey.home;
  const guide = journey.onTrail
    ? 'Return to the main route with Exit trail.'
    : journey.atLaunch
      ? 'Side trail takes you to ' + journey.plan.name + '. Cross your landing again to start a lap.'
      : 'Enter ' + journey.plan.name + ' at the twin lamps.';
  return [
    h(
      'div',
      { className: 'field__position' },
      h('span', {}, inPass ? 'Hidden pass' : journey.onTrail ? journey.plan.name : hud.location.textContent),
      h(
        'span',
        {},
        Math.abs(bearing) < 5
          ? 'At landing'
          : 'Ship ' + (bearing < 0 ? '◀ ' : '▶ ') + Math.round(Math.abs(bearing) / 10) + ' m'
      )
    ),
    key('Resume', restore, 'ui-btn--primary'),
    h(
      'div',
      { className: 'field__views' },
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
      )
    ),
    ...(!journey.onTrail && restored
      ? [
          key(
            inPass ? 'Leave pass' : regionAt(rover.x) === 2 ? 'Return through the pass' : 'Take the hidden pass',
            takePass
          ),
        ]
      : []),
    key('Explorer’s Journal', journal),
    h(
      'details',
      { className: 'field__guide' },
      h('summary', {}, 'Controls', h('span', {}, vehicle === 'Skimming' ? 'Skimmer' : vehicle)),
      h(
        'p',
        {},
        touch ? 'Hold the arrows to move and Boost for speed.' : 'A / D or arrows to move · Space to boost · S to brake'
      ),
      flying && h('p', {}, touch ? 'Hold ↑ to climb and Brake to descend.' : 'W to climb · S to descend'),
      h(
        'p',
        {},
        touch
          ? 'Tap the action to interact. Hold to sweep. Tap the clock to change time.'
          : 'Tap E to interact · Hold E to sweep · T for time · P for photo · J for Journal · X for trail'
      ),
      h(
        'p',
        {},
        vehicle === 'Atlas'
          ? 'Boost, then brake to a complete stop.'
          : flying
            ? 'Boost low, then release to glide.'
            : 'Boost, then release both thrust and boost to coast.'
      ),
      h('p', {}, inPass ? 'Follow the lights or turn back with Exit.' : guide)
    ),
    key('Recall ship', recall, 'field__recall'),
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
