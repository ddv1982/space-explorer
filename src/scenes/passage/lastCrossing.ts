import type { Ending } from '@/config/story/memory';
import type { PlayerStateData } from '@/systems/PlayerState';
import { bridgeRequirements, finales, routes } from '@/systems/narrative/consequences';
import { h, mountUiLayer } from '@/ui/dom';

/** No countdown or default confirmation. A sweep can be repeated without losing any route. */
export function lastCrossing(state: PlayerStateData, close: (decision?: Ending) => void) {
  const layer = mountUiLayer();
  const options = routes(state);
  const { folded, allies, family } = bridgeRequirements(state);
  const needs = [
    !folded && 'a fold on an earlier crossing',
    !allies && 'Veyra’s trust',
    !family && 'two freed calves',
  ].filter(Boolean);
  const hint =
    options.length < 3
      ? 'Hold near each signal for 1.2 s to open more routes.'
      : needs.length
        ? 'Sharing the watch requires ' + needs.join(' · ') + '.'
        : 'Both signals reached.';
  const list = h('div', { className: 'last-crossing__routes' });
  const more = h('button', { type: 'button', className: 'ui-btn', onclick: () => close() }, 'Keep flying');
  const dialog = h(
    'dialog',
    { className: 'ui-panel ui-sheet last-crossing', 'aria-labelledby': 'route-title' },
    h('div', { className: 'ui-frame' }),
    h('div', { className: 'ui-caption' }, 'Solenne  /  Final crossing'),
    h('h2', { id: 'route-title', className: 'ui-heading' }, 'Who keeps the light?'),
    list,
    h('footer', {}, h('span', {}, hint), more)
  );
  for (const id of options) {
    const route = finales[id];
    list.append(
      h(
        'button',
        { type: 'button', onclick: () => close(id) },
        h('strong', {}, route.title),
        h('span', {}, route.choice)
      )
    );
  }
  dialog.oncancel = (e) => {
    e.preventDefault();
    close();
  };
  dialog.onkeydown = (e) => e.stopPropagation();
  layer.append(dialog);
  dialog.showModal();
  more.focus();
  return () => {
    dialog.close();
    layer.remove();
  };
}
