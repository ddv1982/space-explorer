import { getSaveSlotName, type SavedFlight, type SaveSlotViewModel } from '@/systems/saveSlots/viewModel';
import type { SaveSlotId } from '@/systems/SaveSlotStorage';
import { h } from './dom';
import { chartPlanet } from './starChart';

export interface FlightActions {
  onLoadSlot: (id: SaveSlotId, savedAt: string) => void;
  onDeleteSlot: (id: SaveSlotId, savedAt: string) => void;
}

type Actions = FlightActions & { onSaveSlot?: (id: SaveSlotId, savedAt: string | null) => void };

function button(text: string, run: () => void, style = '') {
  const key = h('button', { type: 'button', className: 'ui-btn ' + style }, text);
  key.onclick = run;
  return key;
}

export function sectorLabel(flight: SavedFlight) {
  return `${flight.plus ? 'NG+ S' : 'Sector '}${flight.level} · ${flight.hull}`;
}

function summary(flight: SavedFlight) {
  return h(
    'span',
    { className: 'checkpoint__copy' },
    h('strong', {}, flight.levelName),
    h('small', {}, sectorLabel(flight))
  );
}

/** Only an explicit confirmation button can commit a destructive action. Leaving this
 * screen discards the button and its snapshot, including on resume or tab change. */
export function confirmCheckpoint(
  title: string,
  description: string,
  label: string,
  accept: () => void,
  cancel: () => void
) {
  const back = button('Cancel', cancel);
  const element = h(
    'div',
    { className: 'checkpoint__confirm', role: 'group', 'aria-label': title },
    h('h3', {}, title),
    h('p', {}, description),
    h('div', { className: 'checkpoint__keys' }, button(label, accept, 'ui-btn--danger'), back)
  );
  return { element, back };
}

/** Shared by Saved Flights and Pause. Empty manual slots appear only in Pause. */
export function showCheckpoints(host: HTMLElement, slots: SaveSlotViewModel[], actions: Actions, canSave = false) {
  const previous = host.querySelector<HTMLElement>('[data-slot]:focus-within')?.dataset.slot;

  function list(focus?: string) {
    const rows = slots.map((slot) => {
      const name = getSaveSlotName(slot.id);
      const row = h('button', { type: 'button', className: 'checkpoint', 'data-slot': slot.id });
      const index = h(
        'span',
        { className: 'checkpoint__number' },
        slot.id === 'autosave' ? 'AUTO' : '0' + slot.id.slice(-1)
      );
      if (slot.occupied) {
        row.append(
          index,
          chartPlanet(slot.level),
          summary(slot),
          h('span', { className: 'checkpoint__time' }, slot.when)
        );
        row.setAttribute('aria-label', `${name}, ${slot.levelName}, ${sectorLabel(slot)}, ${slot.date}`);
        row.onclick = () => detail(slot);
      } else {
        row.disabled = !canSave;
        row.setAttribute('aria-label', 'Save to ' + name);
        row.append(
          index,
          h('span', { className: 'checkpoint__empty' }, '+'),
          h(
            'span',
            { className: 'checkpoint__copy' },
            h('strong', {}, canSave ? 'Save sector start' : 'Empty slot'),
            h('small', {}, name)
          )
        );
        row.onclick = () => actions.onSaveSlot?.(slot.id, null);
      }
      return row;
    });
    host.replaceChildren(...rows);
    if (focus) (rows.find((row) => row.dataset.slot === focus && !row.disabled) ?? rows[0])?.focus();
  }

  function detail(slot: SavedFlight) {
    const name = getSaveSlotName(slot.id);
    const back = button('‹ Back', () => list(slot.id), 'checkpoint__back');
    const load = button('Load', () => actions.onLoadSlot(slot.id, slot.savedAt));
    const keys = h('div', { className: 'checkpoint__keys' }, load);
    function confirm(verb: 'Delete' | 'Replace') {
      const remove = verb === 'Delete';
      const prompt = confirmCheckpoint(
        `${verb} ${name}?`,
        `${slot.levelName} · ${slot.hull}\n${remove ? 'This checkpoint will be removed from this device.' : 'The start of this sector will replace this checkpoint.'}`,
        verb + ' ' + name,
        () => {
          if (remove) actions.onDeleteSlot(slot.id, slot.savedAt);
          else actions.onSaveSlot?.(slot.id, slot.savedAt);
        },
        () => detail(slot)
      );
      prompt.element.dataset.slot = slot.id;
      host.replaceChildren(prompt.element);
      prompt.back.focus();
    }
    if (canSave) keys.append(button('Replace', () => confirm('Replace')));
    keys.append(button('Delete', () => confirm('Delete'), 'ui-btn--danger'));
    host.replaceChildren(
      h(
        'div',
        { className: 'checkpoint__detail', 'data-slot': slot.id },
        h('div', { className: 'checkpoint__head' }, back, h('span', {}, name)),
        h('div', { className: 'checkpoint__flight' }, chartPlanet(slot.level), summary(slot)),
        h(
          'p',
          {},
          slot.date,
          ' · ',
          slot.score.toLocaleString('en-US'),
          ' pts · ',
          slot.remainingLives + (slot.remainingLives === 1 ? ' life' : ' lives'),
          !slot.stage && ' · Restarts sector'
        ),
        slot.systemsLabel && h('p', {}, slot.systemsLabel),
        keys
      )
    );
    back.focus();
  }
  list(previous);
}
