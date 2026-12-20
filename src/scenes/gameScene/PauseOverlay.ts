import { choice, navigate } from '@/ui/navigation';
import type Phaser from 'phaser';
import { getShipHull, type ShipHullSpec } from '@/config/shipHulls';
import { getPlayerState } from '@/systems/PlayerState';
import { getGameplayDifficultyTier } from '../../config/gameplayDifficulty';
import { getVisualQualityTier } from '../../config/visualQuality';
import {
  describePickedShipSystems,
  getSystemResonance,
  NO_SHIP_SYSTEMS,
  type ShipSystemSlot,
} from '../../config/shipSystems';
import { AUTOSAVE_SLOT_ID } from '@/systems/SaveSlotStorage';
import { showCheckpoints } from '@/ui/checkpoints';
import { h, mountUiLayer, releaseFocus, setStatus } from '../../ui/dom';
import { createSettingsForm } from '../../ui/settingsForm';
import type { PauseOverlayHandlers, PauseOverlayState, PauseSubview } from './pauseOverlay/types';

/** Shown under the settings subview until the controller reports something more specific. */
const SETTINGS_NOTE = 'Quality applies after restart.';
const STORAGE_UNAVAILABLE_NOTE = 'Checkpoint storage unavailable in this browser.';
const SUBVIEWS: ReadonlyArray<[PauseSubview, string]> = [
  ['checkpoints', 'CHECKPOINTS'],
  ['systems', 'SYSTEMS'],
  ['settings', 'SETTINGS'],
];
const SYSTEM_SLOTS: readonly ShipSystemSlot[] = ['support', 'late'];

/** The status line: the controller's message, else a note about the active subview. */
export function describePauseStatus(
  state: Pick<PauseOverlayState, 'statusMessage' | 'statusOk' | 'storageAvailable'>,
  subview: PauseSubview
): { message: string; tone: 'idle' | 'info' | 'error' } {
  const storageMissing = subview === 'checkpoints' && !state.storageAvailable;
  const note = subview === 'settings' ? SETTINGS_NOTE : storageMissing ? STORAGE_UNAVAILABLE_NOTE : '';
  const tone = state.statusOk === false || storageMissing ? 'error' : state.statusMessage ? 'info' : 'idle';
  return { message: state.statusMessage || note, tone };
}

interface SystemRow {
  element: HTMLElement;
  refresh: (state: PauseOverlayState) => void;
}

/** A picked ship system: its slot, name, what it does, and SWAP to cycle to the slot's next option. */
function createSystemRow(slot: ShipSystemSlot, handlers: PauseOverlayHandlers): SystemRow {
  const kicker = h('span', { className: 'pause-system__slot' });
  const name = h('span');
  const description = h('span', { className: 'pause-system__sub ui-ellipsis' });
  const swap = h('button', { type: 'button', className: 'ui-btn ui-btn--slim' }, 'SWAP');
  swap.addEventListener('click', () => handlers.onCycleSystem(slot));
  const element = h(
    'div',
    { className: 'ui-card pause-system' },
    h('span', { className: 'pause-system__title ui-ellipsis' }, kicker, name),
    description,
    h('div', { className: 'pause-system__actions' }, swap)
  );

  return {
    element,
    refresh(state) {
      const picked = describePickedShipSystems(state.systems).find((system) => system.slot === slot);
      element.hidden = !picked;
      if (!picked) return;
      kicker.textContent = picked.title;
      name.textContent = picked.option.name;
      const option = picked.option;
      description.textContent = state.campaign
        ? option.description
        : (option.expeditionDescription ?? option.description);
      swap.setAttribute('aria-label', `Swap ${picked.title.toLowerCase()}, now ${picked.option.name}`);
    },
  };
}

function createResonanceRow(): SystemRow {
  const name = h('strong');
  const description = h('span');
  const element = h('div', { className: 'ui-card pause-resonance', role: 'status' }, name, description);
  return {
    element,
    refresh(state) {
      const active = getSystemResonance(state.systems);
      element.hidden = !active;
      if (!active) return;
      name.textContent = `RESONANCE · ${active.name}`;
      description.textContent = active.description;
    },
  };
}

/**
 * The pause panel in HTML over the frozen battlefield: PAUSED, a CHECKPOINTS / SYSTEMS / SETTINGS tab
 * strip (SYSTEMS only once the run has a ship system), the active subview, one status line and
 * RESUME / MAIN MENU. Reopening always starts on checkpoints.
 */
export class PauseOverlay {
  private layer: HTMLElement | null = null;
  private panel: HTMLElement | null = null;
  private status: HTMLElement | null = null;
  private resume: HTMLButtonElement | null = null;
  private swapHint: HTMLElement | null = null;
  private refreshCheckpoints?: () => void;
  private systemRows: SystemRow[] = [];
  private tabs = new Map<PauseSubview, { tab: HTMLButtonElement; view: HTMLElement }>();
  private syncSettings: (() => void) | null = null;
  private activeSubview: PauseSubview = 'checkpoints';
  private readonly state: PauseOverlayState = {
    visible: false,
    canResume: true,
    canSave: false,
    storageAvailable: false,
    saveSlots: [],
    systems: NO_SHIP_SYSTEMS,
    campaign: true,
    specialGuns: false,
    statusMessage: '',
  };

  static create(scene: Phaser.Scene, handlers: PauseOverlayHandlers): PauseOverlay {
    return new PauseOverlay().create(handlers, getShipHull(getPlayerState(scene.registry).hull));
  }

  create(handlers: PauseOverlayHandlers, hull: ShipHullSpec): this {
    this.destroy();
    const layer = mountUiLayer();
    layer.hidden = true;

    // The autosave is loaded from the main menu only; pause saves and loads the player's own slots.
    const checkpoints = h('div', { className: 'checkpoints' });
    this.refreshCheckpoints = () => {
      if (!this.state.visible || this.activeSubview !== 'checkpoints') {
        checkpoints.replaceChildren();
        return;
      }
      showCheckpoints(
        checkpoints,
        this.state.saveSlots.filter((slot) => slot.id !== AUTOSAVE_SLOT_ID),
        handlers,
        this.state.canSave
      );
    };
    this.systemRows = SYSTEM_SLOTS.map((slot) => createSystemRow(slot, handlers));
    this.systemRows.push(createResonanceRow());
    const settings = createSettingsForm({
      surface: 'pause',
      difficulty: getGameplayDifficultyTier(),
      quality: getVisualQualityTier(),
      onSelectDifficulty: (tier) => handlers.onSelectDifficulty(tier),
      onSelectQuality: (tier) => handlers.onSelectQuality(tier),
    });
    this.syncSettings = settings.sync;
    const views: Record<PauseSubview, HTMLElement> = {
      checkpoints,
      systems: h(
        'div',
        { className: 'pause__slots' },
        h('p', { className: 'pause__hull' }, h('strong', {}, hull.name), ` · ${hull.role}`),
        ...this.systemRows.map((row) => row.element)
      ),
      settings: settings.element,
    };
    const tabStrip = h('div', { className: 'ui-tabs', role: 'tablist' });
    for (const [subview, label] of SUBVIEWS) {
      const tab = h('button', { type: 'button', className: 'ui-tab', role: 'tab', id: `pause-tab-${subview}` }, label);
      const view = views[subview];
      view.setAttribute('role', 'tabpanel');
      view.setAttribute('aria-labelledby', tab.id);
      tab.addEventListener('click', () => this.selectSubview(subview));
      tabStrip.append(tab);
      this.tabs.set(subview, { tab, view });
    }

    this.resume = h('button', { type: 'button', className: 'ui-btn ui-btn--primary' }, 'RESUME');
    this.resume.addEventListener('click', () => handlers.onResume());
    const mainMenu = h('button', { type: 'button', className: 'ui-btn' }, 'MAIN MENU');
    mainMenu.addEventListener('click', () => handlers.onMainMenu());
    this.status = h('p', { className: 'ui-status pause__status' });
    this.swapHint = h('span', {}, h('kbd', {}, 'Q '), '⇄ Swap guns');
    this.panel = h(
      'section',
      {
        className: 'ui-panel pause__panel',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-label': 'Paused',
        tabIndex: -1,
      },
      h('div', { className: 'ui-frame', 'aria-hidden': 'true' }),
      h(
        'div',
        { className: 'pause__header' },
        h('h2', { className: 'ui-heading ui-heading--marked pause__title' }, 'PAUSED'),
        tabStrip
      ),
      h('div', { className: 'pause__body' }, views.checkpoints, views.systems, views.settings),
      this.status,
      settings.volumeHint,
      h('div', { className: 'pause__actions' }, this.resume, mainMenu),
      h(
        'p',
        { className: 'pause__hint' },
        h('span', {}, h('kbd', {}, 'Esc '), 'Resume'),
        this.swapHint,
        h('span', {}, h('kbd', {}, 'E '), '★ ' + hull.ability)
      )
    );
    layer.append(h('div', { className: 'pause' }, this.panel));
    navigate(this.panel, tabStrip);
    this.layer = layer;
    this.applyState();
    return this;
  }

  setState(nextState: Partial<PauseOverlayState>): void {
    const opening = nextState.visible === true && !this.state.visible;
    if (opening) this.activeSubview = 'checkpoints';
    const statusMessageChanged =
      nextState.statusMessage !== undefined && nextState.statusMessage !== this.state.statusMessage;
    Object.assign(this.state, nextState);
    this.state.statusOk =
      nextState.statusOk ?? (nextState.statusMessage === '' || statusMessageChanged ? true : this.state.statusOk);
    this.applyState();
    if (opening) {
      this.syncSettings?.();
      this.tabs.get(this.activeSubview)?.tab.focus({ preventScroll: true });
    }
  }

  destroy(): void {
    this.layer?.remove();
    this.layer = this.panel = this.status = this.resume = this.swapHint = this.syncSettings = null;
    this.refreshCheckpoints = undefined;
    this.systemRows = [];
    this.tabs.clear();
  }

  private selectSubview(subview: PauseSubview): void {
    if (subview === this.activeSubview) return;
    this.activeSubview = subview;
    this.applyState();
  }

  private applyState(): void {
    if (!this.layer || !this.status || !this.resume || !this.swapHint) return;
    if (!this.state.visible) releaseFocus(this.layer);
    this.layer.hidden = !this.state.visible;
    this.resume.disabled = !this.state.canResume;
    this.refreshCheckpoints?.();
    this.systemRows.forEach((row) => row.refresh(this.state));
    this.swapHint.hidden = !this.state.specialGuns;
    for (const [subview, { tab, view }] of this.tabs) {
      const active = subview === this.activeSubview;
      if (subview === 'systems') tab.hidden = describePickedShipSystems(this.state.systems).length === 0;
      choice(tab, active, 'aria-selected');
      view.toggleAttribute('data-inactive', !active);
      view.inert = !active;
    }
    const { message, tone } = describePauseStatus(this.state, this.activeSubview);
    setStatus(this.status, message, tone);
  }
}
