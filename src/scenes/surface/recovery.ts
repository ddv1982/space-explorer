import type Phaser from 'phaser';
import { h } from '@/ui/dom';
import { fieldPanel, key } from './key';
import { exhausted } from '../shared/moduleRequest';

export interface Visit {
  orbit?: boolean;
  bay?: boolean;
}

export function landingRecovery(scene: Phaser.Scene, layer: HTMLElement, entry: Visit, exit: () => void) {
  const { load } = scene;
  const request = new AbortController();
  const { signal } = request;
  load.xhr.signal = signal;
  let timer: number;
  const back = entry.orbit ? 'Return to orbit' : entry.bay ? 'Return to bay' : 'Return';

  function settle(restart = false) {
    if (signal.aborted) return;
    // Aborting can synchronously complete preload. Let Phaser drain any
    // image decodes before reusing the loader and texture keys on re-entry.
    const loading = load.isLoading();
    request.abort();
    if (restart) scene.scene.restart(entry);
    else if (!loading) exit();
  }

  function show(title: string, message: string, retry = false) {
    const actions = [key(back, () => settle())];
    if (retry) actions.unshift(key('Try again', () => settle(true), 'ui-btn--primary'));
    const panel = fieldPanel(title, [h('p', {}, message), ...actions]);
    layer.replaceChildren(h('div', { className: 'ui-modal' }, panel));
    panel.onkeydown = (event) => {
      if (event.code === 'Escape' && !event.repeat) settle();
    };
    actions[0].focus();
  }

  function finish() {
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', progress);
    load.off('fileprogress', progress).off('progress', progress);
  }
  function progress() {
    clearTimeout(timer);
    if (document.hidden) return;
    timer = window.setTimeout(() => {
      finish();
      show('Still loading', 'You can wait or return.');
    }, 10000);
  }
  document.addEventListener('visibilitychange', progress);
  load.on('fileprogress', progress).on('progress', progress);
  progress();
  return {
    signal,
    finish,
    destroy() {
      finish();
      request.abort();
    },
    unsupported() {
      show('Encounter unavailable', 'This device cannot draw the creature.');
    },
    fail(part: string, error: unknown) {
      finish();
      const retry = error !== exhausted;
      show(
        'Surface unavailable',
        retry ? part + ' could not be loaded.' : 'Landing code unavailable in this tab.',
        retry
      );
    },
  };
}
