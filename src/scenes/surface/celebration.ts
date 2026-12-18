import type Phaser from 'phaser';
import { getLevelConfig } from '@/config/LevelsConfig';
import { milestones } from '@/config/fieldGuide';
import { trails } from '@/config/trails';
import { surfaces } from '@/config/surfaces';
import { radioSetting } from '@/config/story/chapters';
import { audioManager } from '@/systems/AudioManager';
import { relabel } from '@/ui/cinematic';
import { h } from '@/ui/dom';
import type { controls as fieldControls } from './controls';
import type { notices } from './notices';
import { capture } from './panels';

export const duration = 14;
export const titleDuration = 6;
export function titleCard(title: HTMLElement, level: number, completed?: number, award = '') {
  const trail = trails[surfaces[level - 1].event];
  const reward = milestones.find(([n]) => n === completed)?.[1];
  title.replaceChildren(
    h('small', {}, getLevelConfig(level).planetName + ' · A WORLD REMEMBERED'),
    h('h1', {}, trail.spectacle),
    h('p', {}, trail.fragment),
    ...(completed
      ? [h('strong', {}, ['Kestrel · ' + completed + '/' + surfaces.length, reward, award].filter(Boolean).join(' · '))]
      : [])
  );
}

export function celebration(
  scene: Phaser.Scene,
  layer: HTMLElement,
  level: number,
  title: HTMLElement,
  hud: ReturnType<typeof fieldControls>,
  messages: ReturnType<typeof notices>
) {
  const photo = capture(scene, getLevelConfig(level).planetName, 'field__capture');
  photo.hidden = true;
  layer.append(photo);
  let elapsed = 0;
  let welcome = false;
  return {
    start(completed?: number, award?: string) {
      elapsed = 0;
      hud.clear();
      messages.clear();
      hud.bar.hidden = true;
      hud.skip.hidden = photo.hidden = title.hidden = false;
      relabel(hud.skip, 'Skip finale');
      titleCard(title, level, completed, award);
      audioManager.setMusicIntensity(0.85);
      layer.setAttribute('data-celebrating', '');
      welcome = !!completed && radioSetting.get() !== 'off';
    },
    tick(dt: number) {
      elapsed += dt;
      title.hidden = elapsed > titleDuration;
      if (title.hidden && welcome) {
        welcome = false;
        messages.speak('trailHome');
      }
      messages.tick(dt);
      return elapsed;
    },
    get finished() {
      return elapsed >= duration;
    },
    stop() {
      layer.removeAttribute('data-celebrating');
      title.hidden = photo.hidden = hud.skip.hidden = true;
      messages.clear();
      audioManager.setMusicIntensity(0.35);
    },
  };
}
