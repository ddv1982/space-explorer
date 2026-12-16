import type Phaser from 'phaser';
import { pausedCanvas } from '../shared/pausedCanvas';
import type { SurveyTools } from '@/systems/exploration/surveyTools';
import type { Region } from '@/config/regions';
import { audioManager } from '@/systems/AudioManager';
import { nextHour } from '@/systems/exploration/fieldTrip';
import type { controls } from './controls';
import { instrument } from './instruments';
import { h } from '@/ui/dom';
import { key } from './key';
import { postcard, showPanel } from './panels';
import { sightPanel } from './sightPanel';
import type { Visit } from './visit';

// Static HTML can own the screen while the last frame stays on the canvas.
// Cameras need POST_RENDER for PNGs and instruments can change the light.
export function createFieldMenus(
  scene: Phaser.Scene,
  layer: HTMLElement,
  hud: ReturnType<typeof controls>,
  visit: Visit,
  tools: SurveyTools,
  actions: { idle(): void; clearNotice(): void; redraw(): void }
) {
  const { pause, resume, destroy } = pausedCanvas(scene, () => {
    if (visit.mode === 'panel') actions.redraw();
  });
  function suspend() {
    actions.idle();
    visit.mode = 'panel';
    pause();
  }

  function panel(name: string, ...parts: HTMLElement[]) {
    suspend();
    showPanel(hud, name, parts);
  }

  function preview(name: string, ...parts: HTMLElement[]) {
    actions.idle();
    visit.mode = 'panel';
    resume();
    showPanel(hud, name, parts);
  }

  function restore() {
    hud.clear();
    hud.wake();
    hud.modal.hidden = true;
    hud.modal.classList.remove('field__postcard');
    hud.modal.replaceChildren();
    hud.bar.inert = hud.bar.hidden = false;
    layer.onclick = null;
    visit.mode = 'drive';
    audioManager.setPaused('gameplay', false);
    resume();
  }

  function photo(planet: string) {
    preview(
      'Photo mode',
      ...postcard(
        scene,
        planet,
        () => {
          visit.hour = nextHour(visit.hour);
          actions.redraw();
        },
        () => {
          hud.modal.hidden = hud.bar.hidden = true;
          actions.clearNotice();
          visit.mode = 'hidden';
          layer.onclick = (event) => {
            if (event.target === layer) restore();
          };
        },
        restore
      )
    );
  }

  const world = tools.journey.rover.world;
  function tune(complete: () => void, task = world.task) {
    const device = instrument(
      world,
      tools.level,
      visit.hour,
      (newHour) => {
        visit.hour = newHour;
        actions.redraw();
      },
      () => {
        restore();
        complete();
      }
    );
    preview(task, device, key('Keep exploring', restore));
  }

  function sight(region: Region, complete: () => void) {
    actions.clearNotice();
    sightPanel(scene, tools.sights, region, region === 0 ? preview : panel, restore, tune, complete);
    if (region === 0) {
      visit.mode = 'framing';
      hud.bar.hidden = true;
      hud.modal.classList.add('field__postcard');
    }
  }

  function exitTrail(leave: () => void) {
    const { journey } = tools;
    if (journey.completed || !journey.stepsDone) {
      hud.clear();
      return leave();
    }
    panel(
      'Exit ' + journey.plan.name + '?',
      h('p', {}, 'Leaving now resets your progress on this trail. Your discoveries are safe.'),
      key('Stay on trail', restore, 'ui-btn--primary'),
      key('Return to main route', () => {
        restore();
        leave();
      })
    );
  }
  return { exitTrail, suspend, panel, restore, photo, tune, sight, destroy };
}
