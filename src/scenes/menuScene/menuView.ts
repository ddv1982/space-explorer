import { navigate } from '@/ui/navigation';
import { mastery } from '@/config/mastery';
import { fleetCatalog } from '@/config/fleetCatalog';
import { openFleet } from '@/ui/fleet';
import { getSelectedShipHull, getShipHull, type ShipHullSpec } from '@/config/shipHulls';
import { expeditions } from './expeditions';
import type { Mode } from '@/systems/expedition/modes';
import { getTotalLevels } from '@/config/LevelsConfig';
import { starChart, chartPlanet } from '@/ui/starChart';
import { confirmCheckpoint, showCheckpoints, sectorLabel, type FlightActions } from '@/ui/checkpoints';
import { getSaveSlotName, latestFlight, type SavedFlight, type SaveSlotViewModel } from '@/systems/saveSlots/viewModel';
import { getAutoFireSettings } from '../../config/autoFireSettings';
import { isTouchMobileDevice } from '../../utils/device';
import { h, mountUiLayer, releaseFocus, setStatus } from '../../ui/dom';
import { createSettingsForm } from '../../ui/settingsForm';

export interface MenuViewHandlers extends FlightActions {
  onAtlas: () => void;
  onNewRun: (autosave: string | null) => void;
  onSelectHull: (hull: ShipHullSpec) => boolean;
  onExpedition: (mode: Mode, seed?: number) => void;
  /** Opening or closing a menu sheet (plays the menu click). */
  onTogglePanel: () => void;
  settings: Omit<Parameters<typeof createSettingsForm>[0], 'surface'>;
}

export interface MenuView {
  /** The empty band the canvas hero ship flies in. */
  heroSlot: HTMLElement;
  /** True when the secondary buttons changed the space available for the hero. */
  refreshSlots: (slots: SaveSlotViewModel[]) => boolean;
  setStatus: (message: string, isError?: boolean) => void;
  closePanel: () => void;
  destroy: () => void;
}

export function createMenuView(handlers: MenuViewHandlers, focus?: 'atlas' | 'hangar'): MenuView {
  let latest: SavedFlight | undefined;
  let records: SavedFlight[] = [];
  // Read when shown, so the fire part follows an autofire change made in the settings sheet.
  let touch = isTouchMobileDevice();
  const idleHint = (): string => {
    const autoFire = getAutoFireSettings();
    return touch
      ? `DRAG TO FLY  ·  ${autoFire.touch ? 'GUNS FIRE AUTOMATICALLY' : 'TOUCH TO FIRE'}`
      : `WASD TO BROWSE  ·  ENTER TO ${latest ? 'CONTINUE' : 'START'}  ·  ${autoFire.keyboard ? 'GUNS FIRE AUTOMATICALLY' : 'SPACE TO FIRE'}  ·  ESC TO PAUSE`;
  };

  const active = getShipHull(getSelectedShipHull());
  let fleet: ReturnType<typeof openFleet> | undefined;
  const hangar = h(
    'button',
    { type: 'button', className: 'ui-btn menu-hulls__key', 'aria-label': 'Fleet hangar', 'aria-haspopup': 'dialog' },
    active.name + '  /  FLEET HANGAR  ›'
  );
  hangar.onclick = () => {
    if (fleet) return;
    fleet = openFleet({
      active,
      equip: handlers.onSelectHull,
      close: () => {
        fleet?.destroy();
        fleet = undefined;
        hangar.focus();
      },
    });
  };
  const heroSlot = h('div', { className: 'menu__hero' });
  const launch = h('button', { type: 'button', className: 'ui-btn ui-btn--primary' });
  const saved = h('button', { type: 'button', className: 'ui-btn', 'aria-haspopup': 'dialog' }, 'Saved flights');
  const fresh = h('button', { type: 'button', className: 'ui-btn' }, 'NEW RUN');
  const options = h('div', { className: 'menu__options' }, saved, fresh);
  const chart = h('div', { className: 'menu__chart' });
  const settingsButton = h('button', { type: 'button', className: 'ui-btn menu__settings' }, 'SETTINGS');
  const flights = h('button', { type: 'button', className: 'ui-btn menu__flights' }, 'EXPEDITIONS');
  const atlas = h(
    'button',
    { type: 'button', className: 'ui-btn menu__atlas', 'aria-label': 'Planetary Atlas' },
    'Atlas'
  );
  atlas.onclick = handlers.onAtlas;
  const status = h('p', { className: 'ui-status menu__status' });

  const home = h(
    'div',
    { className: 'menu__deck' },
    heroSlot,
    h(
      'div',
      { className: 'menu-hulls' },
      hangar,
      h(
        'p',
        { className: 'menu-hulls__readout' },
        active.role + '  ·  ' + (mastery(active.id).variant ? fleetCatalog.commander[active.id].name : active.ability)
      )
    ),
    h('div', { className: 'menu__run' }, h('div', { className: 'menu__launch' }, launch), options),
    h('div', { className: 'menu__tools' }, settingsButton, flights, atlas),
    chart
  );
  const lockup = h(
    'header',
    { className: 'menu__lockup' },
    h('p', { className: 'menu__kicker' }, 'COMMAND DECK'),
    h('h1', { className: 'ui-title menu__title' }, 'SPACE ', h('span', {}, 'EXPLORER')),
    h('p', { className: 'menu__tagline' }, `${getTotalLevels()} WORLDS. ONE LOST SIGNAL.`)
  );

  const settings = createSettingsForm({ surface: 'menu', ...handlers.settings });
  const done = h('button', { type: 'button', className: 'ui-btn ui-btn--primary ui-sheet__done' }, 'DONE');
  const sheet = h(
    'section',
    {
      className: 'ui-panel ui-sheet',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-labelledby': 'menu-settings-title',
      tabIndex: -1,
    },
    h('div', { className: 'ui-frame', 'aria-hidden': 'true' }),
    h('h2', { className: 'ui-heading ui-heading--marked', id: 'menu-settings-title' }, 'SETTINGS'),
    settings.element,
    settings.volumeHint,
    done
  );
  const modal = h('div', { className: 'ui-modal', hidden: true });

  const list = h('div', { className: 'checkpoints' });
  const notice = h('p', { className: 'ui-status' });
  const close = h('button', { type: 'button', className: 'ui-btn' }, 'Close');
  const board = h(
    'section',
    {
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': 'Saved flights',
      tabIndex: -1,
      className: 'ui-panel ui-sheet saved-flights',
    },
    h('div', { className: 'ui-frame', 'aria-hidden': 'true' }),
    h('div', { className: 'saved-flights__header' }, h('h2', { className: 'ui-heading' }, 'Saved flights'), close),
    list,
    notice
  );
  let opener = settingsButton;
  function showPanel(source: HTMLButtonElement, panel: HTMLElement) {
    handlers.onTogglePanel();
    opener = source;
    lockup.inert = home.inert = true;
    modal.replaceChildren(panel);
    modal.hidden = false;
    (panel.querySelector<HTMLElement>('button:enabled:not([tabindex="-1"])') ?? panel).focus({ preventScroll: true });
  }
  function dismiss() {
    if (modal.hidden) return;
    handlers.onTogglePanel();
    releaseFocus(modal);
    modal.hidden = true;
    modal.replaceChildren();
    lockup.inert = home.inert = false;
    (options.hidden && opener === saved ? launch : opener).focus({ preventScroll: true });
    if (status.dataset.tone === 'idle') setStatus(status, idleHint(), 'idle');
  }

  launch.onclick = () => (latest ? handlers.onLoadSlot(latest.id, latest.savedAt) : handlers.onNewRun(null));
  fresh.onclick = () => {
    const auto = records.find((slot) => slot.id === 'autosave');
    if (!auto) return handlers.onNewRun(null);
    const title = 'Start a new run?';
    const prompt = confirmCheckpoint(
      title,
      `The autosave at ${auto.levelName} will be cleared. Manual saves stay on this device.`,
      'Start new run',
      () => {
        dismiss();
        handlers.onNewRun(auto.savedAt);
      },
      dismiss
    );
    showPanel(
      fresh,
      h(
        'section',
        { role: 'dialog', 'aria-modal': 'true', 'aria-label': title, tabIndex: -1, className: 'ui-panel ui-sheet' },
        h('div', { className: 'ui-frame', 'aria-hidden': 'true' }),
        prompt.element
      )
    );
    prompt.back.focus();
  };
  saved.onclick = () => {
    notice.textContent = '';
    showCheckpoints(list, records, handlers);
    showPanel(saved, board);
  };
  flights.onclick = () => showPanel(flights, expeditions(handlers.onExpedition, dismiss));
  settingsButton.onclick = () => {
    showPanel(settingsButton, sheet);
    settings.sync();
  };
  close.onclick = done.onclick = dismiss;

  function inputHint(next: boolean) {
    if (touch === next) return;
    touch = next;
    if (status.dataset.tone === 'idle') setStatus(status, idleHint(), 'idle');
  }
  const startWithKeyboard = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    inputHint(false);
    if (fleet || !modal.hidden || event.repeat || event.code !== 'Enter' || event.target !== document.body) return;
    event.preventDefault();
    launch.click();
  };
  document.addEventListener('keydown', startWithKeyboard, true);
  const layer = mountUiLayer();
  layer.append(h('div', { className: 'menu' }, lockup, home, status), modal);

  navigate(home);
  navigate(modal);
  layer.addEventListener('pointerdown', (e) => inputHint(e.pointerType === 'touch'));
  (focus === 'atlas' ? atlas : focus === 'hangar' ? hangar : launch).focus({ preventScroll: true });
  return {
    heroSlot,
    refreshSlots(slots) {
      const hadFlight = Boolean(latest);
      records = slots.filter((slot) => slot.occupied);
      latest = latestFlight(slots);
      options.hidden = !latest;
      if (latest) {
        launch.replaceChildren(
          chartPlanet(latest.level),
          h('span', {}, 'Continue', h('small', {}, sectorLabel(latest)))
        );
        launch.setAttribute(
          'aria-label',
          `Continue ${getSaveSlotName(latest.id)}, ${latest.levelName}, ${sectorLabel(latest)}`
        );
      } else {
        launch.replaceChildren(h('span', { className: 'menu__chevron', 'aria-hidden': 'true' }), 'NEW RUN');
        launch.removeAttribute('aria-label');
      }
      const level = latest?.level ?? 1;
      chart.replaceChildren(
        h('p', {}, String(level).padStart(2, '0') + '   /   ' + (latest?.levelName.toUpperCase() ?? 'LUMEN GATE')),
        starChart(level - 1)
      );
      if (!modal.hidden && opener === saved) {
        if (latest) showCheckpoints(list, records, handlers);
        else dismiss();
      }
      return hadFlight !== Boolean(latest);
    },
    setStatus(message, isError = false) {
      if (!modal.hidden && opener === saved) setStatus(notice, message, isError ? 'error' : 'info');
      setStatus(status, message || idleHint(), isError ? 'error' : message ? 'info' : 'idle');
    },
    closePanel: dismiss,
    destroy: () => {
      fleet?.destroy();
      document.removeEventListener('keydown', startWithKeyboard, true);
      layer.remove();
    },
  };
}
