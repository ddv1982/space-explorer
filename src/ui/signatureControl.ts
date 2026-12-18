import { h, mountUiLayer } from './dom';
import type { SignatureMeter } from '@/systems/SignatureMeter';

export function signatureControl(name: string, meter: SignatureMeter, locked: () => boolean) {
  const layer = mountUiLayer();
  const status = h('span');
  const key = h(
    'button',
    { className: 'ui-btn signature', type: 'button', title: name + ' (E)', 'aria-label': 'Activate ' + name },
    h('strong', {}, 'E'),
    status
  );
  let requested = false;
  const request = () => {
    if (!locked() && meter.charge >= 1) requested = true;
  };
  const keyboard = (e: KeyboardEvent) => {
    if (e.code === 'KeyE' && !e.repeat) request();
  };
  key.onkeydown = (event) => {
    if (event.code.startsWith('Arrow')) key.blur();
  };
  key.onclick = () => {
    key.blur();
    request();
  };
  window.addEventListener('keydown', keyboard);
  layer.append(key);
  const cue = h('span', { className: 'signature__cue', hidden: true }, name);
  key.append(cue);
  let prompted = false;
  let until = 0;
  let previous = '';
  return {
    consume() {
      const fire = requested;
      requested = false;
      return fire;
    },
    sync(crowded: boolean, now: number) {
      const blocked = locked();
      if (blocked) requested = false;
      if (key.hidden !== blocked) key.hidden = blocked;
      if (meter.charge < 1) prompted = true;
      if (!blocked && !prompted && crowded) {
        prompted = true;
        until = now + 2500;
      }
      const show = now < until && meter.charge >= 1;
      if (show === cue.hidden) cue.hidden = !show;
      const text =
        meter.remaining > 0
          ? Math.ceil(meter.remaining / 1000) + 's'
          : meter.charge >= 1
            ? 'READY'
            : Math.floor(meter.charge * 100) + '%';
      if (text === previous) return;
      if (text === 'READY' && previous) key.classList.add('recharged');
      else key.classList.remove('recharged');
      previous = text;
      status.textContent = text;
      key.disabled = meter.charge < 1;
      key.classList.toggle('running', meter.remaining > 0);
    },
    destroy() {
      window.removeEventListener('keydown', keyboard);
      layer.remove();
    },
  };
}
