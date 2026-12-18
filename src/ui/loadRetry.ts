import Phaser from 'phaser';
import { h, mountUiLayer, setStatus } from './dom';
export function showLoadRetry(scene: Phaser.Scene, asset: string, retryLoad: () => void = () => scene.scene.restart()) {
  const name = asset.replace(/([a-z])([A-Z])/g, '$1 $2');
  let restarting = false;
  const restart = (): void => {
    if (restarting) return;
    restarting = true;
    cleanup();
    retryLoad();
  };
  const message = h('p', { className: 'ui-status artwork__message' });
  const retry = h(
    'button',
    { type: 'button', className: 'ui-btn ui-btn--primary', 'aria-label': `Retry ${name.toLowerCase()}` },
    'RETRY  /  ENTER'
  );
  retry.addEventListener('click', restart);
  const layer = mountUiLayer();
  layer.append(
    h(
      'div',
      { className: 'ui-modal' },
      h(
        'section',
        { className: 'ui-panel artwork', 'aria-label': `${name} loading` },
        h('div', { className: 'ui-frame', 'aria-hidden': 'true' }),
        message,
        retry
      )
    )
  );
  setStatus(message, `${name} could not be loaded.`, 'error');
  function key(event: KeyboardEvent) {
    if (event.code === 'Escape' || event.code === 'Enter' || event.code === 'Tab') {
      event.stopImmediatePropagation();
      event.preventDefault();
      if (event.code === 'Enter' && !event.repeat) restart();
    }
  }
  layer.addEventListener('keydown', key, true);
  retry.focus();
  const cleanup = (): void => {
    layer.remove();
    layer.removeEventListener('keydown', key, true);
    scene.events.off(Phaser.Scenes.Events.SHUTDOWN, cleanup);
    scene.events.off(Phaser.Scenes.Events.DESTROY, cleanup);
  };
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);
  scene.events.once(Phaser.Scenes.Events.DESTROY, cleanup);
}
