import { bearing } from '@/systems/exploration/guidance';
import { hints } from '@/config/fieldGuide';
import { createStoredPreference } from '@/storage/storedPreference';
import { pin, type SurveyTools } from '@/systems/exploration/surveyTools';
import type Phaser from 'phaser';
import { capturePhoto } from '@/systems/photo';
import { shouldShowTouchHints } from '@/systems/hardwareKeyboardDetection';
import { h, shortcut } from '@/ui/dom';
import type { controls } from './controls';
import { fieldPanel, key } from './key';

export function showPanel(hud: ReturnType<typeof controls>, name: string, parts: HTMLElement[]) {
  hud.clear();
  hud.bar.inert = true;
  hud.modal.hidden = false;
  const card = fieldPanel(name, parts);
  hud.modal.replaceChildren(card);
  // Enter activates the focused choice. Leave focus on the panel for
  // pointer users so opening a panel never scrolls past its instructions.
  const first = coarsePointer() ? null : card.querySelector<HTMLButtonElement>('button:enabled');
  (first ?? card).focus({ preventScroll: true });
}

export function postcard(scene: Phaser.Scene, planet: string, light: () => void, hide: () => void, back: () => void) {
  return [
    h('p', {}, hints.camera),
    capture(scene, planet),
    key('Change light', light),
    key('Hide controls', hide),
    shortcut(key('Back', back), 'Escape', 'Esc'),
  ];
}

// Migrate the original bearing preference when the pilot first sets the HUD mode.
const legacy = createStoredPreference('space-explorer.bearings.v1', (v) => v !== false);
const immersive = createStoredPreference('space-explorer.immersive.v1', (v) => v === true || !legacy.get());
const coarsePointer = () => window.matchMedia('(pointer:coarse)').matches;
export const touchControls = () => shouldShowTouchHints(coarsePointer());
export function isImmersive() {
  return immersive.get();
}
export function setImmersive(value: boolean) {
  if (!legacy.get()) legacy.set(true);
  immersive.set(value);
}
export function syncHud(hud: ReturnType<typeof controls>, tools: SurveyTools, guiding = false) {
  // A pin reveals guidance only until cleared or recovered.
  const hidden = !guiding && isImmersive() && !tools.tracking;
  if (hud.nav.hidden !== hidden) {
    hud.nav.hidden = hidden;
    hud.bar.toggleAttribute('data-immersive', hidden);
  }
}
export function pauseOptions(
  hud: ReturnType<typeof controls>,
  tools: SurveyTools,
  restore: () => void,
  journal: () => void,
  recall: () => void
) {
  const { journey } = tools;
  const { rover } = journey;
  const touch = touchControls();
  const vehicle = rover.world.vehicle;
  const flying = vehicle === 'Flight';
  const home = journey.home;
  return [
    h(
      'div',
      { className: 'field__position' },
      h('span', {}, hud.location.textContent),
      h('span', {}, Math.abs(home) < 5 ? 'At landing' : 'Ship ' + bearing(home))
    ),
    shortcut(key('Resume', restore, 'ui-btn--primary'), 'Escape', 'Esc'),
    h(
      'div',
      { className: 'field__views' },
      key(journey.wideView ? 'Standard camera' : 'Wide camera', () => {
        journey.wideView = !journey.wideView;
        restore();
      }),
      key(tools.tracking ? 'Clear bearing' : hud.nav.hidden ? 'Show bearings' : 'Hide bearings', () => {
        if (tools.sights.tracked !== undefined) tools.sights.tracked = undefined;
        else if (tools.pin !== undefined) pin(tools.level);
        else setImmersive(!hud.nav.hidden);
        syncHud(hud, tools);
        restore();
      })
    ),
    key('Explorer’s Journal', journal),
    h(
      'details',
      { className: 'field__guide' },
      h('summary', {}, 'Controls', h('span', {}, vehicle === 'Skimming' ? 'Skimmer' : vehicle)),
      h('p', {}, touch ? hints.steerTouch : hints.steer),
      flying && h('p', {}, touch ? hints.flyTouch : hints.fly),
      h('p', {}, touch ? hints.interactTouch : hints.interact),
      h('p', {}, rover.spec.skillHint),
      h('p', {}, hints.arrival)
    ),
    key('Recall ship', recall, 'field__recall'),
  ];
}

export function capture(scene: Phaser.Scene, planet: string, style = 'ui-btn--primary', saved?: () => void) {
  const button = key(
    'Save PNG',
    () => {
      if (button.hasAttribute('aria-busy')) return;
      button.setAttribute('aria-busy', 'true');
      button.textContent = 'Saving…';
      capturePhoto(
        scene.game,
        () => button.isConnected && !button.hidden,
        (blob) => {
          button.removeAttribute('aria-busy');
          button.textContent = blob ? 'Save PNG' : 'Retry PNG';
          if (!blob) return;
          const url = URL.createObjectURL(blob);
          window.setTimeout(() => URL.revokeObjectURL(url), 10000);
          h('a', { href: url, download: planet + '.png' }).click();
          saved?.();
        }
      );
    },
    style
  );
  return button;
}
