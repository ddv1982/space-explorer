import {
  getSelectedShipHull,
  getShipHull,
  isShipHullUnlocked,
  listShipHulls,
  type ShipHullSpec,
} from '@/config/shipHulls';
import { expeditions } from './expeditions';
import type { Mode } from '@/systems/expedition/modes';
import { getTotalLevels } from '@/config/LevelsConfig';
import { starChart } from '@/ui/starChart';
import {
  AUTOSAVE_SLOT_ID,
  SAVE_SLOT_IDS,
  getSaveSlotName,
  type SaveSlotId,
  type SaveSlotViewModel,
} from '../../systems/SaveSlotStorage';
import { getAutoFireSettings } from '../../config/autoFireSettings';
import { isTouchMobileDevice } from '../../utils/device';
import { h, mountUiLayer, releaseFocus, setStatus } from '../../ui/dom';
import { createSettingsForm } from '../../ui/settingsForm';

export interface MenuViewHandlers {
  onNewRun: () => void;
  onSelectHull: (hull: ShipHullSpec) => boolean;
  onExpedition: (mode: Mode, seed?: number) => void;
  onLoadSlot: (slotId: SaveSlotId) => void;
  onDeleteSlot: (slotId: SaveSlotId) => void;
  /** Opening or closing the settings sheet (plays the menu click). */
  onToggleSettings: () => void;
  settings: Omit<Parameters<typeof createSettingsForm>[0], 'surface'>;
}

export interface MenuView {
  /** The empty band the canvas hero ship flies in. */
  heroSlot: HTMLElement;
  refreshSlots: (slots: SaveSlotViewModel[], storageAvailable: boolean) => void;
  setStatus: (message: string, isError?: boolean) => void;
  closeSettings: () => void;
  destroy: () => void;
}

interface SlotCard {
  id: SaveSlotId;
  element: HTMLElement;
  refresh: (model: SaveSlotViewModel | undefined, storageAvailable: boolean) => void;
}

/**
 * A save slot as a glass card: tap to resume, DEL to clear; dim and inert when empty. The autosave
 * card shows only while it holds a run, since it is not a slot the player chose.
 */
function createSlotCard(slotId: SaveSlotId, handlers: MenuViewHandlers): SlotCard {
  const title = h('span', { className: 'menu-slot__title ui-ellipsis' });
  const detail = h('span', { className: 'menu-slot__detail ui-ellipsis' });
  const systems = h('span', { className: 'menu-slot__systems ui-ellipsis' });
  const savedAt = h('span', { className: 'menu-slot__time ui-ellipsis' });
  const load = h('button', { type: 'button', className: 'ui-btn menu-slot__load' }, title, detail, systems, savedAt);
  const del = h('button', { type: 'button', className: 'ui-btn ui-btn--danger menu-slot__del' }, 'DEL');
  load.addEventListener('click', () => handlers.onLoadSlot(slotId));
  del.addEventListener('click', () => handlers.onDeleteSlot(slotId));
  const element = h('div', { className: 'menu-slot' }, load, del);

  return {
    id: slotId,
    element,
    refresh(model, storageAvailable) {
      const occupied = Boolean(model?.occupied);
      const name = model?.title || getSaveSlotName(slotId);
      element.toggleAttribute('data-occupied', occupied);
      element.hidden = slotId === AUTOSAVE_SLOT_ID && !occupied;
      title.textContent = name;
      detail.textContent = model?.subtitle || 'EMPTY';
      systems.textContent = model?.systemsLabel ?? '';
      systems.hidden = !systems.textContent;
      savedAt.textContent = occupied ? (model?.savedAtLabel ?? '') : '';
      savedAt.hidden = !occupied;
      load.disabled = !occupied || !storageAvailable;
      load.setAttribute('aria-label', `Load ${name}`);
      del.setAttribute('aria-label', `Delete ${name}`);
      del.hidden = !occupied;
    },
  };
}

function hullReadout(hull: ShipHullSpec) {
  const hp = hull.hpDelta ? ` · ${hull.hpDelta > 0 ? '+' : ''}${hull.hpDelta} hull` : '';
  const shields = hull.startingShields ? ` · +${hull.startingShields} shield` : '';
  return `${hull.role} · ${hull.homeGun.toUpperCase()}${hp}${shields}`;
}

function createHullSelector(select: MenuViewHandlers['onSelectHull']) {
  const active = getShipHull(getSelectedShipHull());
  const readout = h('p', { className: 'menu-hulls__readout', role: 'status' }, hullReadout(active));
  const buttons = listShipHulls().map((hull) => {
    const locked = !isShipHullUnlocked(hull.id);
    const button = h(
      'button',
      {
        type: 'button',
        className: 'ui-btn menu-hulls__key',
        'data-hull': hull.id,
        'aria-pressed': hull.id === active.id,
        'aria-label': locked ? `${hull.name}, locked` : hull.name,
        title: locked ? hull.unlockHint : hull.summary,
      },
      locked && h('span', { className: 'menu-hulls__lock', 'aria-hidden': 'true' }),
      hull.shortName
    );
    button.addEventListener('click', () => {
      if (!select(hull)) {
        readout.textContent = hull.unlockHint;
        readout.dataset.locked = hull.id;
        return;
      }
      for (const key of buttons) key.setAttribute('aria-pressed', String(key === button));
      delete readout.dataset.locked;
      readout.textContent = hullReadout(hull);
    });
    return button;
  });
  return h(
    'div',
    { className: 'menu-hulls', role: 'group', 'aria-label': 'Ship hull' },
    h('div', { className: 'menu-hulls__keys' }, ...buttons),
    readout
  );
}

/**
 * The command deck in HTML: kicker, glowing title and tagline, an empty band where the canvas hero
 * flies, NEW RUN, the save-slot cards, SETTINGS and a status line, plus the settings sheet.
 */
export function createMenuView(handlers: MenuViewHandlers): MenuView {
  // Read when shown, so the fire part follows an autofire change made in the settings sheet.
  const idleHint = (): string => {
    const autoFire = getAutoFireSettings();
    return isTouchMobileDevice()
      ? `DRAG TO FLY  ·  ${autoFire.touch ? 'GUNS FIRE AUTOMATICALLY' : 'TOUCH TO FIRE'}`
      : `ENTER TO START  ·  WASD / ARROWS  ·  ${autoFire.keyboard ? 'GUNS FIRE AUTOMATICALLY' : 'SPACE TO FIRE'}  ·  ESC TO PAUSE`;
  };

  const heroSlot = h('div', { className: 'menu__hero' });
  const launch = h(
    'button',
    { type: 'button', className: 'ui-btn ui-btn--primary' },
    h('span', { className: 'menu__chevron', 'aria-hidden': 'true' }),
    'NEW RUN'
  );
  launch.addEventListener('click', handlers.onNewRun);
  const cards = SAVE_SLOT_IDS.map((slotId) => createSlotCard(slotId, handlers));
  const settingsButton = h('button', { type: 'button', className: 'ui-btn menu__settings' }, 'SETTINGS');
  const flights = h('button', { type: 'button', className: 'ui-btn menu__flights' }, 'EXPEDITIONS');
  const status = h('p', { className: 'ui-status menu__status' });

  const home = h(
    'div',
    { className: 'menu__deck' },
    heroSlot,
    createHullSelector(handlers.onSelectHull),
    h(
      'div',
      { className: 'menu__run' },
      h('div', { className: 'menu__launch' }, launch),
      h('div', { className: 'menu__slots' }, ...cards.map((card) => card.element))
    ),
    h('div', { className: 'menu__tools' }, settingsButton, flights),
    h('div', { className: 'menu__chart' }, h('p', {}, '01   /   LUMEN GATE'), starChart(0))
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
    h('h2', { className: 'ui-heading', id: 'menu-settings-title' }, 'SETTINGS'),
    settings.element,
    done
  );
  const modal = h('div', { className: 'ui-modal', hidden: true }, sheet);

  let opener = settingsButton;
  const setOpen = (open: boolean, source = settingsButton): void => {
    if (open === !modal.hidden) return;
    handlers.onToggleSettings();
    if (!open) releaseFocus(modal);
    modal.hidden = !open;
    lockup.inert = open;
    home.inert = open;
    if (open) {
      opener = source;
      const panel = source === flights ? expeditions(handlers.onExpedition, () => setOpen(false)) : sheet;
      modal.replaceChildren(panel);
      if (panel === sheet) settings.sync();
      panel.focus({ preventScroll: true });
    } else {
      opener.focus({ preventScroll: true });
      // An idle footer re-reads the controls line, which may now say the guns fire automatically.
      if (status.dataset.tone === 'idle') setStatus(status, idleHint(), 'idle');
    }
  };
  flights.onclick = () => setOpen(true, flights);
  settingsButton.addEventListener('click', () => setOpen(true));
  done.addEventListener('click', () => setOpen(false));

  const startWithKeyboard = (event: KeyboardEvent) => {
    if (!modal.hidden || event.repeat || event.code !== 'Enter' || event.target !== document.body) return;
    event.preventDefault();
    handlers.onNewRun();
  };
  document.addEventListener('keydown', startWithKeyboard);
  const layer = mountUiLayer();
  layer.append(h('div', { className: 'menu' }, lockup, home, status), modal);

  return {
    heroSlot,
    refreshSlots(slots, storageAvailable) {
      for (const card of cards) {
        card.refresh(
          slots.find((slot) => slot.id === card.id),
          storageAvailable
        );
      }
    },
    setStatus(message, isError = false) {
      setStatus(status, message || idleHint(), isError ? 'error' : message ? 'info' : 'idle');
    },
    closeSettings: () => setOpen(false),
    destroy: () => {
      document.removeEventListener('keydown', startWithKeyboard);
      layer.remove();
    },
  };
}
