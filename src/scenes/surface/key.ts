import { navigate } from '@/ui/navigation';
import { h } from '@/ui/dom';
export function key(label: string, onclick: () => void, style = '') {
  return h('button', { className: 'ui-btn ' + style, type: 'button', onclick }, label);
}

export function fieldPanel(name: string, parts: HTMLElement[]) {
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
    h('h2', { className: 'ui-heading ui-heading--marked' }, name),
    ...parts
  );
  navigate(card);
  return card;
}
