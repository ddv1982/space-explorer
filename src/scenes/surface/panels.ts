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
  card.focus({ preventScroll: true });
}

export function postcard(scene: Phaser.Scene, planet: string, light: () => void, hide: () => void, back: () => void) {
  return [
    h('p', {}, 'Change the light or hide the controls to frame a photo. Tap the view or press Esc to return.'),
    key(
      'Save PNG',
      () => {
        scene.game.events.once(Phaser.Core.Events.POST_RENDER, () => {
          scene.game.canvas.toBlob((blob) => {
            if (!blob) return;
            const url = URL.createObjectURL(blob);
            h('a', { href: url, download: planet + '.png' }).click();
            window.setTimeout(() => URL.revokeObjectURL(url), 10000);
          });
        });
      },
      'ui-btn--primary'
    ),
    key('Change light', light),
    key('Hide controls', hide),
    key('Back', back),
  ];
}
