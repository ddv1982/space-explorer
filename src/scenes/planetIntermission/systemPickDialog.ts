import { navigate } from '@/ui/navigation';
import { fleetCatalog } from '@/config/fleetCatalog';
import { wornRefits, type Branches, type UpgradeEvaluation } from '@/config/UpgradesConfig';
import { shipyardAssetUrl } from '@/config/shipyardSprites';
import {
  getSystemResonance,
  setShipSystem,
  type ShipSystems,
  type SystemResonance,
  type ShipSystemId,
  type ShipSystemSlotDef,
} from '../../config/shipSystems';
import { h, mountUiLayer } from '../../ui/dom';

export interface SystemPickDialog {
  destroy: () => void;
}

/**
 * A free pick of one ship system out of three, shown over the refit bay. With `current` null it is the
 * slot's first pick, offered before any shopping, and modal: the run carries on only once a system is
 * chosen, so nobody skips it by accident. With `current` set it is a free swap the player opened: the
 * current option is marked and focused, and Escape keeps it (reported as picking it again).
 */
export function createSystemPickDialog(
  slot: ShipSystemSlotDef,
  systems: ShipSystems,
  onPick: (id: ShipSystemId) => void
): SystemPickDialog {
  const current = systems[slot.slot];
  return choose(
    slot.options.map((option) => ({
      ...option,
      resonance: getSystemResonance(setShipSystem(systems, slot.slot, option.id)),
    })),
    current,
    onPick,
    current ? 'SWAP SHIP SYSTEM  ·  FREE' : 'NEW SHIP SYSTEM  ·  FREE',
    `${current ? 'SWAP' : 'CHOOSE'} YOUR ${slot.title}`
  );
}

export function offerDrive(onPick: (hot: boolean) => void, hot = false, trial = false) {
  return choose(
    [
      { id: 'standard', name: 'STANDARD', description: 'Keep your entire launch repair.' },
      {
        id: 'hot',
        name: 'HOT LAUNCH',
        description: 'Start one hull point down. Shorten firing cooldown by 12% for the next sector.',
      },
    ] as const,
    hot ? 'hot' : 'standard',
    (id) => onPick(id === 'hot'),
    trial ? 'MIRA SHOAL  ·  FLIGHT TRIAL' : 'SILENT EXPANSE  ·  RECOVERED TECH',
    'TUNE YOUR DRIVE'
  );
}

/** The pilot's own hull with these parts bolted on, stacked from the same sheets the sector flies. */
function pictureRefit(hull: string, branches: Branches) {
  const { refitParts } = fleetCatalog;
  const layers = wornRefits(branches).map((frame) => ['refits', frame / (refitParts.length - 1)] as const);
  const sheets = [...layers.reverse(), [hull === 'vanguard' ? 'player' : hull, 0.5] as const];
  const picture = h('span', { className: 'pick__ship', 'aria-hidden': 'true' });
  Object.assign(picture.style, {
    backgroundImage: sheets.map(([file]) => `url(/${shipyardAssetUrl(file)})`).join(),
    backgroundPosition: sheets.map(([, at]) => `${at * 100}% 0`).join(),
    // Each sheet is one row of frames, so its height sets the scale.
    backgroundSize: 'auto 100%',
  });
  return picture;
}

export function offerSpecialisation(
  offer: UpgradeEvaluation,
  hull: string,
  branches: Branches | undefined,
  done: (part?: { id: string; name: string }) => void
) {
  const { key } = offer.upgrade;
  const parts = fleetCatalog.branches[key];
  const current = offer.branch?.selected;
  const caption = offer.cost
    ? `CHOOSE ONE · ${offer.cost} CR · FREE SWAPS AFTER PURCHASE`
    : 'SWAP SPECIALISATION · FREE';
  return choose(
    [
      ...parts.map((part) => ({
        ...part,
        // The turrets carry their own specialisation beside the hull.
        picture: key === 'turrets' ? undefined : pictureRefit(hull, { ...branches, [key]: part.id }),
      })),
      { id: 'back', name: 'Back', description: 'Keep your current build.' },
    ],
    current ?? null,
    (id) => done(id === current ? undefined : parts.find((part) => part.id === id)),
    caption,
    offer.upgrade.name,
    () => done()
  );
}

function choose<T extends string>(
  choices: readonly {
    id: T;
    name: string;
    description: string;
    resonance?: SystemResonance | null;
    picture?: HTMLElement;
  }[],
  current: T | null,
  onPick: (id: T) => void,
  caption: string,
  title: string,
  cancel?: () => void
) {
  const options = choices.map((option) => {
    const description = h('span', { className: 'pick__detail', id: `pick-${option.id}-detail` }, option.description);
    const resonance =
      option.resonance &&
      h(
        'span',
        { className: 'pick__resonance', id: `pick-${option.id}-resonance` },
        h('strong', {}, `RESONANCE · ${option.resonance.name}`),
        ' ',
        option.resonance.description
      );
    const button = h(
      'button',
      {
        type: 'button',
        className: option.picture ? 'ui-btn pick__option pick__option--part' : 'ui-btn pick__option',
        'aria-label': option.name,
        'aria-describedby': resonance ? `${description.id} ${resonance.id}` : description.id,
        'aria-pressed': current ? String(option.id === current) : undefined,
      },
      option.picture,
      h(
        'span',
        { className: 'pick__name' },
        option.name,
        option.id === current && h('span', { className: 'pick__current', 'aria-hidden': 'true' }, 'CURRENT')
      ),
      description,
      resonance
    );
    button.addEventListener('click', () => onPick(option.id));
    return button;
  });
  const sheet = h(
    'section',
    {
      className: 'ui-panel ui-sheet pick',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-labelledby': 'pick-title',
      tabIndex: -1,
    },
    h('div', { className: 'ui-frame', 'aria-hidden': 'true' }),
    h('p', { className: 'ui-caption' }, caption),
    h('h2', { className: 'ui-heading', id: 'pick-title' }, title),
    h('div', { className: 'pick__options' }, ...options)
  );
  const modal = h('div', { className: 'ui-modal' }, sheet);
  navigate(modal);
  modal.addEventListener('keydown', (event) => {
    if (event.code === 'Escape' && (current || cancel)) {
      // Handled here: the bay behind must not also read Escape as "carry on".
      event.preventDefault();
      event.stopPropagation();
      if (cancel) cancel();
      else if (current) onPick(current);
    }
  });

  // The dialog lives in its own layer above the refit bay; the scene makes the bay inert meanwhile.
  const layer = mountUiLayer();
  layer.append(modal);
  // A first pick starts on the first option; a swap starts on the current one.
  const currentIndex = choices.findIndex((option) => option.id === current);
  const initial = options[Math.max(0, currentIndex)];
  initial.focus({ preventScroll: true });
  initial.scrollIntoView({ block: 'nearest' });
  return { destroy: () => layer.remove() };
}
