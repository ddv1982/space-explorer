import { h } from '@/ui/dom';
export function key(label: string, onclick: () => void, style = '') {
  return h('button', { className: 'ui-btn ' + style, type: 'button', onclick }, label);
}
