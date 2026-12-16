import Phaser from 'phaser';
import type { SurveyTools } from '@/systems/exploration/surveyTools';
import type { Region } from '@/config/regions';
import { audioManager } from '@/systems/AudioManager';
import { nextHour } from '@/systems/exploration/fieldTrip';
import type { controls } from './controls';
import { instrument } from './instruments';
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
  const { game, scale } = scene;
  function freeze() {
    game.pause();
  }
  // Resizing the backing canvas clears its pixels. Reproject the frozen
  // world once, without running a simulation tick behind the menu.
  function repaint() {
    if (visit.mode !== 'panel') return;
    actions.redraw();
    if (game.isPaused) {
      game.events.once(Phaser.Core.Events.POST_RENDER, freeze);
      game.resume();
    }
  }
  scale.on(Phaser.Scale.Events.RESIZE, repaint);
  function resume() {
    game.events.off(Phaser.Core.Events.POST_RENDER, freeze);
    game.resume();
  }
  function destroy() {
    scale.off(Phaser.Scale.Events.RESIZE, repaint);
    resume();
  }
  function suspend() {
    actions.idle();
    visit.mode = 'panel';
    freeze();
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

  return { suspend, panel, restore, photo, tune, sight, destroy };
}
