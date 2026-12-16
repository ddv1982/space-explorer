import { readAtlas } from '@/config/atlas';
import { journalGoals, worlds } from '@/config/discoveries';
import { disciplines, isShipHullUnlocked, listShipHulls, type Discipline, type ShipHullSpec } from '@/config/shipHulls';
import { liveries, mastery, paintHull, paintAvailable } from '@/config/mastery';
import { PLAYER_CONFIG } from '@/config/playerConfig';
import { shipyardAssetUrl } from '@/config/shipyardSprites';
import { h, mountUiLayer } from './dom';
import { getBackgroundMotion } from '@/config/motionSettings';

interface FleetOptions {
  active: ShipHullSpec;
  refit?: { discipline?: Discipline };
  equip: (hull: ShipHullSpec, discipline?: Discipline) => boolean;
  close: () => void;
}

function view(hull: ShipHullSpec) {
  const sprite = h('span', { className: 'fleet__ship', 'aria-hidden': 'true' });
  const file = hull.id === 'vanguard' ? 'player' : hull.id;
  sprite.style.backgroundImage = 'url(/' + shipyardAssetUrl(file) + ')';
  return sprite;
}

function button(label: string, action: () => void) {
  return h('button', { className: 'ui-btn', type: 'button', onclick: action }, label);
}

export function openFleet(options: FleetOptions) {
  const layer = mountUiLayer();
  const dialog = h('dialog', { className: 'fleet ui-panel', 'aria-label': 'Fleet hangar' });
  const detail = h('div', { className: 'fleet__detail' });
  const list = h('div', { className: 'fleet__list', role: 'group', 'aria-label': 'Ship hull' });
  const close = button('Close', options.close);
  const title = h('header', {}, h('h2', { className: 'ui-heading' }, 'Fleet hangar'), close);
  const roster = listShipHulls();
  const progress = readAtlas();
  const cards = roster.map((hull) => {
    const locked = !isShipHullUnlocked(hull.id);
    const card = button('', () => preview(hull));
    card.setAttribute('aria-label', hull.name + (locked ? ', locked' : ''));
    card.toggleAttribute('data-locked', locked);
    const active = hull.id === options.active.id;
    card.toggleAttribute('data-equipped', active);
    card.append(
      view(hull),
      h('span', {}, hull.shortName),
      h('small', { 'aria-hidden': 'true' }, locked ? 'Locked' : active ? 'Active' : '')
    );
    if (active) card.setAttribute('aria-current', 'true');
    return card;
  });
  list.append(...cards);
  let discipline = options.refit?.discipline;
  function preview(hull: ShipHullSpec) {
    detail.scrollTop = 0;
    const unlocked = isShipHullUnlocked(hull.id);
    const { count, paint } = mastery(hull.id);
    cards.forEach((card, i) => card.setAttribute('aria-pressed', String(roster[i] === hull)));
    // Keep the roster frame on screen until this particular preview is ready.
    const sprite = view(hull);
    const portrait = h('img', { className: 'fleet__ship', alt: '', draggable: false });
    portrait.onload = () => sprite.replaceWith(portrait);
    portrait.src = '/' + shipyardAssetUrl('hangar-' + hull.id);
    const bay = h('div', { className: 'fleet__stage' }, sprite, h('span', { className: 'fleet__pulse' }));
    for (let i = 0; i < 6; i++) bay.append(h('i', { 'aria-hidden': 'true' }));
    bay.dataset.hull = hull.id;
    bay.toggleAttribute('data-locked', !unlocked);
    const demo = button('▶  Demo · ' + hull.ability, () => {
      bay.classList.remove('demo');
      void bay.offsetWidth;
      bay.classList.add('demo');
    });
    const stats = h('div', { className: 'fleet__stats' });
    const active = options.active;
    const rate = (spec: ShipHullSpec) => Number((1000 / (PLAYER_CONFIG.baseFireRate * spec.cadence)).toFixed(1));
    for (const [label, value, baseline] of [
      ['Hull', PLAYER_CONFIG.baseMaxHp + hull.hpDelta, PLAYER_CONFIG.baseMaxHp + active.hpDelta],
      ['Shield', hull.startingShields, active.startingShields],
      ['Speed', hull.flight.maxSpeed, active.flight.maxSpeed],
      ['Shots/s', rate(hull), rate(active)],
    ] as const) {
      const diff = Number((value - baseline).toFixed(1));
      const change = diff
        ? h(
            'span',
            {
              className: 'fleet__delta',
              'aria-label': (diff > 0 ? 'plus ' : 'minus ') + Math.abs(diff) + ' versus ' + active.name,
            },
            (diff > 0 ? '+' : '') + diff
          )
        : null;
      stats.append(
        h(
          'div',
          {},
          h('small', {}, label),
          h('strong', {}, label === 'Shots/s' ? value.toFixed(1) : String(value), change)
        )
      );
    }
    const record = h(
      'p',
      { className: 'fleet__record', role: 'status' },
      unlocked
        ? (count >= 7 ? 'Ace' : count >= 3 ? 'Pathfinder' : 'Mastery') + ' · ' + count + ' sectors'
        : hull.unlockHint
    );
    let scheme = paint;
    const finishes = liveries.map((item, i) => {
      const key = button(item.name + (count < item.sectors ? ' · ' + item.sectors : ''), () => {
        scheme = i;
        repaint();
      });
      key.disabled = !paintAvailable(i, count, progress);
      key.title =
        i === 4
          ? 'Remember ' + journalGoals.dawn + ' worlds in the Journal'
          : i === 3
            ? 'Collect all ' + worlds + ' planetary memories'
            : item.name + ' · clear ' + item.sectors + ' distinct sectors with this hull';
      key.hidden = i >= 3 && key.disabled;
      return key;
    });
    function repaint() {
      finishes.forEach((key, i) => key.setAttribute('aria-pressed', String(i === scheme)));
      bay.dataset.paint = String(scheme);
    }
    repaint();
    const equip = button(!unlocked ? 'Locked' : options.refit ? 'Prepare ship' : 'Select ship', () => {
      if (!isShipHullUnlocked(hull.id)) return;
      paintHull(hull.id, scheme);
      if (options.equip(hull, discipline)) options.close();
    });
    equip.classList.add('ui-btn--primary');
    equip.disabled = !unlocked;
    const focus = h('div', { className: 'fleet__choices' });
    const summary = h('p');
    if (options.refit && unlocked) {
      for (const id of Object.keys(disciplines) as Discipline[]) {
        const key = button(id, () => {
          discipline = id;
          refresh();
        });
        key.dataset.focus = id;
        focus.append(key);
      }
      function refresh() {
        summary.textContent = discipline ? disciplines[discipline] : 'Choose a specialisation. Change it at any refit.';
        for (const key of focus.querySelectorAll('button'))
          key.setAttribute('aria-pressed', String(key.dataset.focus === discipline));
      }
      refresh();
    }
    detail.toggleAttribute('data-locked', !unlocked);
    detail.replaceChildren(
      h('div', { className: 'fleet__preview' }, bay, demo),
      h(
        'div',
        { className: 'fleet__spec' },
        h(
          'div',
          { className: 'fleet__title' },
          h('h3', {}, hull.name),
          h('small', {}, hull.role + '  /  ' + hull.homeGun)
        ),
        stats,
        h('p', { className: 'fleet__ability' }, hull.description),
        record,
        unlocked &&
          h(
            'div',
            { className: 'fleet__paints' },
            h('small', {}, 'Livery'),
            h('div', { className: 'fleet__choices', role: 'group', 'aria-label': 'Livery' }, ...finishes)
          ),
        options.refit &&
          unlocked &&
          h('div', { className: 'fleet__focus' }, h('small', {}, 'Specialisation'), focus, summary),
        equip
      )
    );
  }
  dialog.toggleAttribute('data-still', getBackgroundMotion() === 'still');
  dialog.append(
    h('div', { className: 'ui-frame', 'aria-hidden': 'true' }),
    title,
    h('div', { className: 'fleet__body' }, list, detail)
  );
  dialog.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') {
      e.preventDefault();
      options.close();
    }
  });
  dialog.oncancel = (e) => {
    e.preventDefault();
    options.close();
  };
  layer.append(dialog);
  preview(options.active);
  dialog.showModal();
  cards[roster.indexOf(options.active)].focus();
  return {
    destroy() {
      dialog.close();
      layer.remove();
    },
  };
}
