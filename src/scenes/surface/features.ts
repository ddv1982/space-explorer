import type Phaser from 'phaser';
import { discoveryCount, site } from '@/config/discoveries';
import { hullTint } from '@/config/mastery';
import { getLevelConfig } from '@/config/LevelsConfig';
import { milestones } from '@/systems/exploration/journal';
import { route } from '@/systems/exploration/survey';
import type { controls as fieldControls } from './controls';
import type { notices } from './notices';
import { radioSetting } from '@/config/story/chapters';
import { trails } from '@/config/trails';
import { surfaces, type Surface } from '@/config/surfaces';
import type { ShipHullId } from '@/config/shipHulls';
import { audioManager } from '@/systems/AudioManager';
import { generateEffectsParticleTextures, PARTICLE_ATLAS, PARTICLE } from '@/systems/effects/particleTextureFactory';
import { ease } from '@/systems/flight/passage';
import { h } from '@/ui/dom';
import { dialogue, receiver } from '../cinematics/radio';
import { approachShip } from '../passage/vista';
import { ambient } from './ambient';
import { phenomena } from './phenomena';
import { daylight } from './light';
import { key } from './key';
import { capture } from './panels';

const restoredSky = { restore: 1 };

export type AtlasFeature = 'origin' | 'home' | 'echo' | 'replay';

const duration = 14;
const titleDuration = 6;
function titleCard(title: HTMLElement, level: number, completed?: number, award = '') {
  const trail = trails[surfaces[level - 1].event];
  const reward = milestones.find(([n]) => n === completed)?.[1];
  title.replaceChildren(
    h('small', {}, getLevelConfig(level).planetName + ' · ' + discoveryCount + ' OF ' + discoveryCount),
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
      hud.skip.textContent = 'Skip finale';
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

export function finale(
  scene: Phaser.Scene,
  layer: HTMLElement,
  world: Surface,
  hull: ShipHullId,
  still: boolean,
  finish: () => void
) {
  generateEffectsParticleTextures(scene);
  const sky = daylight(scene, world),
    show = phenomena(scene, world),
    life = ambient(scene, world);
  const ship = approachShip(scene, hull);
  const level = surfaces.indexOf(world) + 1;
  ship.image.setTint(hullTint(hull));
  layer.append(capture(scene, getLevelConfig(level).planetName, 'field__capture'));
  let t = 0,
    next = 0;
  return (dt: number, title: HTMLElement) => {
    if (!t) titleCard(title, level);
    t += dt;
    const u = still ? 0.5 : t / duration;
    const { width: w, height: h } = scene.scale;
    const light = sky(still ? 9 : 4 + u * 5, 0, 1.04, still ? 0 : t, restoredSky);
    const resonance = show(still ? 0 : t, still ? 7 : t, 0);
    life(light, 0, resonance, false);
    ship.place(w * (0.48 + 0.12 * u), h * (0.8 - 0.4 * u), Math.min(w, h) * (0.22 - 0.17 * u), 0, 0.38);
    title.hidden = t > titleDuration;
    if (next < 7 && t >= next * 1.6) audioManager.playDiscoveryNote(world.chord[next++ % 3], 0.3);
    if (t >= duration) finish();
  };
}

// Steer through three remembered places at your own pace. The next beacon
// waits until its fragment has been read, even when motion is disabled.
export function missingDay(
  scene: Phaser.Scene,
  layer: HTMLElement,
  world: Surface,
  hull: ShipHullId,
  still: boolean,
  finish: () => void,
  hud: ReturnType<typeof fieldControls>,
  title: HTMLElement
) {
  generateEffectsParticleTextures(scene);
  const sky = daylight(scene, world),
    ship = approachShip(scene, hull),
    echo = approachShip(scene, 'oriole');
  ship.image.setTint(hullTint(hull));
  echo.image.setTint(0xffffff);
  const lamps = surfaces.map(() => scene.add.image(0, 0, PARTICLE_ATLAS, PARTICLE.flare).setBlendMode(1).setDepth(2));
  const marker = scene.add.image(0, 0, 'surface-relics').setDepth(3);
  const halo = scene.add.image(0, 0, PARTICLE_ATLAS, PARTICLE.glow).setBlendMode(1).setDepth(3);
  const routeX = route(surfaces.length)[site.relay] + 2600;
  const memories = [
    { level: 1, lane: 1 },
    { level: 7, lane: -1 },
    { level: surfaces.length, lane: 0 },
  ];
  const radio = receiver();
  const script = dialogue(['trailSignal', 'trailAnswer'], 15, (id) => {
    if (radioSetting.get() !== 'off') radio.speak(id);
  });
  const text = h('p', { role: 'status' });
  let step = 0,
    x = 0,
    aim = 0,
    t = 0,
    hold = 0,
    reading = false;
  const lane = () => memories[step].lane;
  const place = () => surfaces[memories[step].level - 1];
  function steer(dx: number) {
    if (reading || step === memories.length) return;
    aim = Math.max(-1, Math.min(1, aim + dx));
    audioManager.playDiscoveryNote(world.chord[aim + 1], 0.36, 0, 'sine', aim * 0.8);
    hint();
  }
  const west = key('◀ West', () => steer(-1)),
    east = key('East ▶', () => steer(1));
  const follow = key(
    'Continue',
    () => {
      step++;
      if (step === memories.length) {
        panel.hidden = true;
        marker.setVisible(false);
        halo.setVisible(false);
        return;
      }
      reading = false;
      hold = 0;
      hint();
      panel.focus({ preventScroll: true });
    },
    'ui-btn--primary'
  );
  const panel = h('div', { className: 'echo__flight', tabIndex: -1 }, text, west, east, follow);
  function hint() {
    title.replaceChildren(
      h('small', {}, getLevelConfig(memories[step].level).planetName + ' · ' + (step + 1) + ' / ' + memories.length),
      h('h1', {}, 'The missing day')
    );
    const memory = place(),
      frame = trails[memory.event].relics[site.relay];
    marker.setTexture(frame < 6 ? 'surface-relics' : 'surface-monuments', frame % 6);
    const direction = lane() - aim;
    text.textContent =
      memory.names[site.relay] +
      ' · ' +
      (direction === 0 ? 'Listening…' : direction < 0 ? 'Follow the light west' : 'Follow the light east');
    follow.hidden = true;
    west.hidden = east.hidden = false;
  }
  layer.setAttribute('data-echo', '');
  hud.steerWithKeys(steer);
  layer.append(panel, radio.node);
  hint();
  return (dt: number) => {
    t += dt;
    const ending = step === memories.length;

    const { width: w, height } = scene.scale,
      span = Math.min(w, height);
    const motion = still ? 0 : t;
    const altitude = height < 400 ? 0.53 : 0.6;
    x = still ? aim : x + (aim - x) * (1 - Math.exp(-dt * 5));
    if (ending) script.update(dt);
    else {
      const memory = place();
      if (Math.abs(x - lane()) > 0.05) hold = 0;
      else if (!reading && (hold += dt) > 0.8) {
        reading = true;
        west.hidden = east.hidden = true;
        follow.hidden = false;
        follow.textContent = step === memories.length - 1 ? 'Follow Oriole' : 'Next echo';
        text.textContent = trails[memory.event].fragment;
        title.replaceChildren(
          h('small', {}, 'KESTREL  /  ' + (step + 1) + ' OF ' + memories.length),
          h('h1', {}, getLevelConfig(memories[step].level).planetName)
        );
        memory.chord.forEach((note, i) => audioManager.playDiscoveryNote(note, 0.4, i * 0.24));
        follow.focus({ preventScroll: true });
      }
      halo
        .setPosition(w * (0.5 + lane() * 0.28), height * 0.37 + span * 0.082)
        .setDisplaySize(span * 0.37, span * 0.09)
        .setTint(memory.colour)
        .setAlpha(0.8);
      marker
        .setPosition(w * (0.5 + lane() * 0.28), height * 0.37)
        .setDisplaySize(span * 0.22, span * 0.22)
        .setAlpha(reading ? 1 : 0.75)
        .setTint(reading ? 0xffffff : memory.colour);
    }
    const u = script.progress;
    title.hidden = ending;
    sky(still ? 6 : 5 + 3 * u, routeX, 1.05, motion, restoredSky);
    lamps.forEach((lamp, i) => {
      const drift = (motion * 0.19 + i / lamps.length) % 1,
        size = span * (0.06 + 0.1 * drift);
      const target = ending ? 0 : lane();
      lamp
        .setPosition(
          w * (0.5 + 0.28 * (target + (x - target) * drift) + 0.018 * Math.sin(i + motion)),
          height * (0.4 + drift * (altitude - 0.4))
        )
        .setDisplaySize(size, size * 0.52)
        .setTint(0xffdb94)
        .setAlpha(0.72 * (1 - u) * Math.sin(Math.PI * drift));
    });
    const p = still ? 0.5 : ease(u * 2);
    ship.place(w * (0.5 + x * 0.28 - 0.12 * p), height * (altitude - 0.1 * p), span * 0.17, (aim - x) * 0.4, 0.4);
    echo.place(w * 0.64, height * (0.36 + 0.16 * p), span * (0.06 + 0.12 * p), 0, 0.4, ending ? p : 0);
    if (u === 1) finish();
  };
}
