import type { WeatherFront } from '@/systems/exploration/weatherFront';
import { audioManager } from '@/systems/AudioManager';
import { nextHour } from '@/systems/exploration/fieldTrip';
import type { controls } from './controls';
import type { FieldRecords } from './expeditionFlight';
import { instrument } from './instruments';
import { openJournal } from './journal';
import { key } from './key';
import { postcard, showPanel } from './panels';
import { sightPanel } from './sightPanel';
import type { SurfaceContext, Visit } from './visit';

// Static HTML can own the screen while the last frame stays on the canvas.
// Cameras need POST_RENDER for PNGs and instruments can change the light.
export function createFieldMenus(
  { scene, layer, hull, level }: SurfaceContext,
  hud: ReturnType<typeof controls>,
  visit: Visit,
  { tools, log, snapshot, messages }: FieldRecords,
  front: Pick<WeatherFront, 'regional'>,
  actions: { idle?(): void; redraw(): void; dashboard(): void; replay(): void }
) {
  let closeJournal: (() => void) | undefined;
  function suspend(mode: 'panel' | 'preview') {
    actions.idle?.();
    visit.overlay(mode);
  }

  function panel(name: string, ...parts: HTMLElement[]) {
    suspend('panel');
    showPanel(hud, name, parts);
  }

  function preview(name: string, ...parts: HTMLElement[]) {
    suspend('preview');
    showPanel(hud, name, parts);
  }

  function close() {
    hud.clear();
    hud.wake();
    hud.modal.hidden = true;
    hud.modal.classList.remove('field__postcard', 'field__camera');
    hud.modal.replaceChildren();
    hud.bar.inert = hud.bar.hidden = false;
    layer.onclick = null;
    audioManager.setPaused('gameplay', false);
  }

  function restore() {
    close();
    visit.drive();
  }

  function journal() {
    if (visit.mode !== 'drive' && visit.mode !== 'panel') return;
    if (visit.mode === 'panel') close();
    hud.clear();
    suspend('panel');
    messages.clear();
    tools.save();
    closeJournal = openJournal(layer, {
      level,
      atlas: snapshot,
      visit: { hull, tools, mask: log.mask, storm: front.regional },
      close() {
        closeJournal = undefined;
        restore();
        actions.dashboard();
      },
      replay: actions.replay,
    });
  }

  function changeLight(hour: number) {
    visit.hour = hour;
    actions.redraw();
  }

  function hideControls() {
    hud.modal.hidden = hud.bar.hidden = true;
    visit.overlay('hidden');
    layer.onclick = (event) => {
      if (event.target === layer) restore();
    };
  }

  function photo(planet: string) {
    messages.clear();
    hud.bar.hidden = true;
    hud.modal.classList.add('field__postcard', 'field__camera');
    preview('Photo mode', ...postcard(scene, planet, () => changeLight(nextHour(visit.hour)), hideControls, restore));
  }

  const world = tools.journey.rover.world;
  function tune(complete: () => void, task: string) {
    const device = instrument(world, tools.level, visit.hour, changeLight, () => {
      restore();
      complete();
    });
    preview(task, device, key('Keep exploring', restore));
  }

  function sight(region: 0 | 1, complete: () => void) {
    messages.clear();
    sightPanel(scene, tools.sights, region, region === 0 ? preview : panel, restore, tune, complete);
    if (region === 0) {
      visit.overlay('framing');
      hud.bar.hidden = true;
      hud.modal.classList.add('field__postcard');
    }
  }

  return { panel, close, restore, photo, sight, journal, destroy: () => closeJournal?.() };
}
