import { story } from '@/config/story/catalog';
import type { PlayerStateData } from '@/systems/PlayerState';
import { cinematicButton } from '@/ui/cinematic';
import { h } from '@/ui/dom';
import { landingSites, landingTargets } from '../shared/landingSites';
import type { createVista } from './vista';
import type { crossingView } from './view';
import type { passageContacts } from './contacts';

export function orbitLanding(
  view: ReturnType<typeof crossingView>,
  vista: ReturnType<typeof createVista>,
  contacts: ReturnType<typeof passageContacts>,
  state: PlayerStateData,
  explore: (region: number) => void
) {
  const { level } = state;
  const names = story.crossing.sites[level - 1];
  const targets = vista.forecast && landingTargets(vista.forecast);
  let sites = landingSites(level, state);
  let shown = -1;
  const selected = () => Math.max(0, shown);
  const open = cinematicButton('Landing sites', 'E', () => explore(selected()));
  const number = h('b');
  const beacon = h('button', { type: 'button', className: 'crossing__beacon' }, number, 'Landing site');
  // The permanent Landing sites action opens the same selection even if this marker moves out of view.
  beacon.tabIndex = -1;
  // A moving marker may be hidden or replaced before the finger lifts.
  let pressed = -1;
  beacon.onpointerdown = () => {
    pressed = shown;
  };
  beacon.onclick = (e) => {
    if (!e.detail || pressed === shown) explore(selected());
  };
  open.hidden = beacon.hidden = true;
  view.skip.before(open);
  view.root.append(beacon);
  let focus = false;
  function hide() {
    if (!beacon.hidden) beacon.hidden = true;
    shown = -1;
  }
  return {
    suspend(active: boolean) {
      if (active) focus = view.root.contains(document.activeElement);
      else {
        sites = landingSites(level, state);
        if (focus) open.focus({ preventScroll: true });
      }
    },
    available(enabled: boolean) {
      if (open.hidden === enabled) open.hidden = !enabled;
      if (!enabled) hide();
    },
    region(x: number, y: number) {
      const region = vista.region(x, y);
      if (region !== undefined) return sites.ports & (1 << region) ? region : 0;
    },
    place(w: number, h: number, px: number, py: number, late: boolean) {
      if (!targets || open.hidden) return;
      const unit = Math.min(w, h);
      for (const i of sites.rows) {
        if (shown !== -1 && shown !== i) continue;
        const { x, y } = vista.project(targets[i]);
        const cx = Math.round(Math.max(53, Math.min(w - 53, x)));
        const cy = Math.round(y);
        const gap = shown < 0 ? 12 : 0;
        if (
          Math.abs(cx - x) > 92 - gap ||
          cy < 96 + gap ||
          cy > h - (late ? 195 : w < 560 ? 176 : 130) - gap ||
          contacts.hit(cx, cy, 57 + gap) ||
          Math.hypot(px - cx, py - cy) < unit * 0.12 + 57 + gap ||
          (late && Math.hypot(w * 0.5 - cx, h * 0.43 - cy) < unit * 0.18 + 57)
        )
          continue;
        if (shown !== i) {
          shown = i;
          number.textContent = '0' + (i + 1);
          beacon.setAttribute('aria-label', `Landing site ${number.textContent} · ${names[i]}`);
          beacon.hidden = false;
        }
        beacon.style.transform = `translate(${cx}px,${cy}px) translate(-50%,-50%)`;
        beacon.style.setProperty('--leader', `${Math.round(x - cx)}px`);
        return;
      }
      hide();
    },
    open,
  };
}
