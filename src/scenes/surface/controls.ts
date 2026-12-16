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
  const held = new Set<string>();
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
  const top = h(
    'div',
    { className: 'field__top' },
    telemetry,
    h(
      'div',
      { className: 'field__actions' },
      time,
      key('Photo', () => act('photo')),
      key('Pause', () => act('pause')),
      shortcut(
        key('Recall', () => act('recall')),
        'R'
      )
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
    pending = '';
    gauge.hidden = true;
  }
  function begin(token: string) {
    if (pending) return;
    pending = token;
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
    if (!swept || !e.detail) act('scan');
    swept = false;
  };
  action.onpointerdown = (e) => {
    if (e.button !== 0) return;
    action.setPointerCapture(e.pointerId);
    begin('pointer');
  };
  action.onpointerup = action.onpointercancel = () => {
    if (pending === 'pointer') cancel();
  };
  action.oncontextmenu = (e) => e.preventDefault();
  action.title = 'Tap to interact · Hold to scan the landscape';
  function hold(text: string, code: string, label: string, hotkey: string) {
    const button = h('button', { className: 'ui-btn', type: 'button' }, text);
    button.setAttribute('aria-label', label);
    button.onpointerdown = (e) => {
      e.preventDefault();
      button.setPointerCapture(e.pointerId);
      held.add(code);
    };
    button.onlostpointercapture = () => held.delete(code);
    button.onkeydown = (e) => {
      if (e.code === 'Space' || e.code === 'Enter') held.add(code);
    };
    button.onkeyup = (event) => {
      if (event.code === 'Space' || event.code === 'Enter') held.delete(code);
    };
    button.onblur = () => held.delete(code);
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
      held.add(event.code);
    } else if (!event.repeat) {
      if ((event.code === 'KeyE' || event.code === 'KeyF') && skip.hidden) begin(event.code);
      if (event.code === 'KeyX') act('trail');
      if (event.code === 'KeyJ') act('journal');
      if (event.code === 'KeyR') act('recall');
      if (event.code === 'KeyP') act('photo');
      if (event.code === 'KeyT') act('clock');
      if (event.code === 'Enter' && !skip.hidden && !(event.target instanceof HTMLButtonElement)) act('skip');
    }
  }
  function up(event: KeyboardEvent) {
    held.delete(event.code);
    if (pending === event.code) {
      cancel();
      if (!swept) act('scan');
      swept = false;
    }
  }
  const clear = () => {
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
      for (const token of held) {
        switch (codes[token] ?? token) {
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
