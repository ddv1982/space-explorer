import { vehicles, type Vehicle } from '@/config/surfaces';
import { h, releaseFocus } from '@/ui/dom';
import { key } from './key';

const sweepMs = 420;

export type Action = 'trail' | 'journal' | 'sweep' | 'scan' | 'recall' | 'pause' | 'photo' | 'clock' | 'skip';
export function controls(
  layer: HTMLElement,
  name: string,
  vehicle: Vehicle,
  hull: string,
  act: (action: Action) => void
) {
  const flying = vehicles[vehicle].lift > 0;
  // A keyboard alias, a focused button and every captured pointer own
  // separate holds. Only the last release turns the light off.
  const held = new Map<string, string>();
  const buttons = new Map<string, HTMLButtonElement>();
  function press(token: string, code: string) {
    if (held.has(token) || !buttons.has(code)) return;
    held.set(token, code);
    buttons.get(code)?.toggleAttribute('data-held', true);
  }
  function release(token: string) {
    const code = held.get(token);
    if (!code) return;
    held.delete(token);
    for (const other of held.values()) if (other === code) return;
    buttons.get(code)?.removeAttribute('data-held');
  }
  let steer: ((dx: number) => void) | undefined;
  let idle = 0;
  function wake() {
    idle = 0;
    if (hud.hasAttribute('data-idle')) hud.removeAttribute('data-idle');
  }
  const time = key('', () => act('clock'));
  time.setAttribute('aria-label', 'Change local time');
  const location = h('span');
  const telemetry = h(
    'div',
    { className: 'field__telemetry' },
    h(
      'div',
      { className: 'field__identity' },
      h('strong', {}, name),
      h('small', {}, (flying ? hull : vehicle) + ' / ', location)
    )
  );
  function shortcut(button: HTMLButtonElement, key: string) {
    button.setAttribute('aria-keyshortcuts', key);
    button.append(h('kbd', { 'aria-hidden': 'true' }, key));
    return button;
  }
  const recall = shortcut(
    key('Recall', () => act('recall')),
    'R'
  );
  const photo = key('Photo', () => act('photo'));
  const top = h(
    'div',
    { className: 'field__top' },
    telemetry,
    h(
      'div',
      { className: 'field__actions' },
      time,
      photo,
      key('Pause', () => act('pause')),
      recall
    )
  );
  const nav = h('span', { className: 'field__bearing' });
  const scan = h('span', {}, 'Scan');
  // Delay only the contextual action until release. A held press fires
  // a sweep once, and its release must never board, enter a trail or collect.
  const gauge = h('span', { hidden: true, className: 'field__charge', 'aria-hidden': 'true' });
  gauge.style.animationDuration = sweepMs + 'ms';
  let pending = '',
    swept = false;
  let timer: number | undefined;
  function cancel() {
    window.clearTimeout(timer);
    action.removeAttribute('data-held');
    pending = '';
    gauge.hidden = true;
  }
  function begin(token: string) {
    if (pending) return;
    pending = token;
    action.toggleAttribute('data-held', true);
    gauge.hidden = false;
    swept = false;
    timer = window.setTimeout(() => {
      swept = true;
      act('sweep');
    }, sweepMs);
  }
  const actionKey = h('kbd', { 'aria-hidden': 'true' });
  const action = h(
    'button',
    { type: 'button', className: 'ui-btn ui-btn--primary', 'aria-keyshortcuts': 'E F' },
    scan,
    gauge,
    actionKey
  );
  action.onclick = (e) => {
    if (pending) return;
    if (!swept || !e.detail) act('scan');
    swept = false;
  };
  action.onpointerdown = (e) => {
    if (e.button !== 0 || pending) return;
    action.setPointerCapture(e.pointerId);
    begin('pointer' + e.pointerId);
  };
  action.onlostpointercapture =
    action.onpointerup =
    action.onpointercancel =
      (e) => {
        if (pending === 'pointer' + e.pointerId) cancel();
      };
  action.oncontextmenu = (e) => e.preventDefault();
  action.title = 'Tap to interact · Hold to scan the landscape';
  function hold(text: string, code: string, label: string, hotkey: string) {
    const button = h('button', { className: 'ui-btn', type: 'button' }, text);
    button.setAttribute('aria-label', label);
    buttons.set(code, button);
    button.onpointerdown = (e) => {
      e.preventDefault();
      button.setPointerCapture(e.pointerId);
      press('pointer' + e.pointerId, code);
    };
    button.onlostpointercapture = (e) => release('pointer' + e.pointerId);
    button.onkeydown = (e) => {
      if (e.code === 'Space' || e.code === 'Enter') press('focus' + e.code, code);
    };
    button.onblur = () => {
      release('focusSpace');
      release('focusEnter');
    };
    return shortcut(button, hotkey);
  }
  const moving = h(
    'div',
    { className: 'field__drive' },
    hold('◀', 'Left', flying ? 'Fly left' : 'Drive left', 'A'),
    hold('▶', 'Right', flying ? 'Fly right' : 'Drive right', 'D'),
    hold('Brake', 'Brake', 'Brake', 'S'),
    vehicle === 'Flight' && hold('↑', 'Lift', 'Climb', 'W'),
    hold('Boost', 'Boost', 'Boost', 'Space'),
    action
  );
  const trailLabel = h('span');
  const trail = shortcut(
    key('', () => act('trail')),
    'X'
  );
  trail.prepend(trailLabel);
  trail.hidden = true;
  const course = h('div', { className: 'field__course' }, nav, trail);
  const bottom = h('div', { className: 'field__bottom' }, course, moving);
  const skip = key('Skip landing', () => act('skip'), 'field__skip');
  const hud = h('div', { className: 'field__hud' }, top, bottom);
  // Release pointer focus before a dialog remembers its opener. Otherwise
  // Space can activate the restored button instead of boosting after close.
  hud.addEventListener(
    'click',
    (event) => {
      if (event.detail > 0) releaseFocus(hud);
    },
    true
  );
  const note = h('div', { className: 'field__note', role: 'status' });
  const modal = h('div', { className: 'ui-modal', hidden: true });
  layer.append(hud, note, skip, modal);
  const codes: Record<string, string> = {
    ArrowLeft: 'Left',
    KeyA: 'Left',
    ArrowRight: 'Right',
    KeyD: 'Right',
    KeyS: 'Brake',
    ArrowDown: 'Brake',
    KeyW: 'Lift',
    ArrowUp: 'Lift',
    Space: 'Boost',
  };
  const taps: Record<string, [Action, HTMLElement?]> = {
    KeyX: ['trail', trail],
    KeyJ: ['journal'],
    KeyT: ['clock', time],
    KeyP: ['photo', photo],
    KeyR: ['recall', recall],
  };
  function down(event: KeyboardEvent) {
    if (layer.querySelector('dialog[open]')) return;
    if (event.code === 'Escape') {
      if (!event.repeat) act('pause');
      return;
    }
    if (!modal.hidden || event.altKey || event.metaKey || event.ctrlKey) return;
    const code = codes[event.code];
    if (code) {
      if (steer && (code === 'Left' || code === 'Right')) {
        event.preventDefault();
        if (!event.repeat) steer(code === 'Left' ? -1 : 1);
        return;
      }
      if (event.code === 'Space' && event.target instanceof HTMLButtonElement && event.target.matches(':focus-visible'))
        return;
      event.preventDefault();
      if (!hud.hidden && !hud.inert && !event.repeat) press(event.code, code);
    } else if (!event.repeat) {
      const tap = taps[event.code];
      if (tap) {
        if (!hud.hidden && !hud.inert) {
          const button = tap[1] ?? telemetry.querySelector('button');
          button?.animate([{ filter: 'brightness(1.65)' }, { filter: 'none' }], { duration: 175 });
        }
        act(tap[0]);
      }
      if ((event.code === 'KeyE' || event.code === 'KeyF') && !hud.hidden && !hud.inert) begin(event.code);
      if (event.code === 'Enter' && !skip.hidden && !(event.target instanceof HTMLButtonElement)) act('skip');
    }
  }
  function up(event: KeyboardEvent) {
    release(event.code);
    release('focus' + event.code);
    if (pending === event.code) {
      cancel();
      if (!swept) act('scan');
      swept = false;
    }
  }
  const clear = () => {
    for (const button of buttons.values()) button.removeAttribute('data-held');
    held.clear();
    cancel();
  };
  hud.addEventListener('focusin', wake);
  layer.addEventListener('pointerdown', wake, true);
  layer.addEventListener('pointermove', wake);
  window.addEventListener('keydown', wake, true);
  window.addEventListener('blur', clear);
  window.addEventListener('keydown', down, true);
  window.addEventListener('keyup', up, true);
  const input = { drive: 0, brake: false, boost: false, lift: 0 };
  return {
    steerWithKeys(fn: (dx: number) => void) {
      steer = fn;
    },
    time,
    location,
    telemetry,
    nav,
    trail,
    trailLabel,
    scan,
    actionKey,
    bar: hud,
    skip,
    note,
    modal,
    clear,
    rest(dt: number, quiet: boolean) {
      if (
        !quiet ||
        pending ||
        held.size ||
        (hud.contains(document.activeElement) && document.activeElement?.matches(':focus-visible'))
      )
        return wake();
      if (idle < 4 && (idle += dt) >= 4) hud.setAttribute('data-idle', '');
    },
    wake,
    get idle() {
      return idle >= 4;
    },
    read() {
      let left = false,
        right = false;
      input.brake = input.boost = false;
      input.lift = 0;
      for (const code of held.values()) {
        switch (code) {
          case 'Left':
            left = true;
            break;
          case 'Right':
            right = true;
            break;
          case 'Brake':
            input.brake = true;
            break;
          case 'Boost':
            input.boost = true;
            break;
          case 'Lift':
            input.lift = 1;
            break;
        }
      }
      input.drive = Number(right) - Number(left);
      if (input.brake) input.lift = -1;
      return input;
    },
    destroy() {
      clear();
      hud.removeEventListener('focusin', wake);
      layer.removeEventListener('pointerdown', wake, true);
      layer.removeEventListener('pointermove', wake);
      window.removeEventListener('keydown', wake, true);
      window.removeEventListener('blur', clear);
      window.removeEventListener('keydown', down, true);
      window.removeEventListener('keyup', up, true);
    },
  };
}
