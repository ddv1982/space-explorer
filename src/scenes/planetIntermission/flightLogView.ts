import { EXPEDITION } from '@/config/expedition';
import { getLevelConfig } from '@/config/LevelsConfig';
import { flightLog } from '@/systems/narrative/flightLog';
import type { PlayerStateData } from '@/systems/PlayerState';
import { h, mountUiLayer } from '@/ui/dom';

export function openFlightLog(state: PlayerStateData, close: () => void) {
  const layer = mountUiLayer();
  const list = h('div', { className: 'journal__pages', tabIndex: 0, role: 'region', 'aria-label': 'Flight records' });
  let current = 0;
  const records = flightLog(state);
  const allies = [
    state.truce && 'Veyra accepted a truce.',
    state.korven === 'ally' && 'Korven joined your side.',
    state.defector && 'A patrol pilot escaped under your protection.',
  ].filter(Boolean);
  if (allies.length) list.append(h('h3', {}, 'Open channels'), h('p', {}, allies.join(' ')));
  for (const entry of records) {
    if (entry.level !== current) {
      current = entry.level;
      list.append(h('h3', {}, String(current).padStart(2, '0') + '  /  ' + getLevelConfig(current).planetName));
    }
    list.append(h('p', {}, h('strong', {}, entry.title), entry.detail));
  }
  if (!records.length && !allies.length)
    list.append(
      h(
        'p',
        {},
        'Follow the three lights near a station to recover a recording. Fly beside a transport to bring its crew home.'
      )
    );
  const done = h('button', { className: 'ui-btn ui-btn--primary ui-sheet__done', type: 'button' }, 'Return to bay');
  const dialog = h(
    'dialog',
    { className: 'ui-panel ui-sheet journal', 'aria-labelledby': 'journal-title' },
    h('div', { className: 'ui-frame', 'aria-hidden': 'true' }),
    h('h2', { id: 'journal-title', className: 'ui-heading' }, 'Flight log'),
    h('p', { className: 'journal__lead' }, EXPEDITION[state.level - 1].log),
    list,
    done
  );
  layer.append(dialog);
  dialog.addEventListener('keydown', (event) => {
    event.stopPropagation();
    if (event.code === 'Escape') {
      event.preventDefault();
      close();
    }
  });
  dialog.oncancel = (event) => {
    event.preventDefault();
    close();
  };
  done.onclick = close;
  dialog.showModal();
  list.focus();
  return {
    destroy() {
      dialog.close();
      layer.remove();
    },
  };
}
