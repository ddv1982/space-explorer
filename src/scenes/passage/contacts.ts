import Phaser from 'phaser';
import { radioSetting, type Line } from '@/config/story/chapters';
import { storyFlight } from '@/systems/expedition/modes';
import { story } from '@/config/story/catalog';
import type { Crossing } from '@/config/crossings';
import { surveyBit, hasSurvey } from '@/config/expedition';
import { audioManager } from '@/systems/AudioManager';
import type { crossingDestination } from '@/systems/expedition/progression';
import { collectContact, earnedLaunchShield } from '@/systems/expedition/rewards';
import type { PlayerStateData } from '@/systems/PlayerState';
import { resolution, canBridge } from '@/systems/narrative/consequences';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';
import { ease, crossingPlan } from '@/systems/flight/passage';
import { filmImage } from './vista';
import type { crossingView } from './view';

export function passageContacts(
  scene: Phaser.Scene,
  state: PlayerStateData,
  route: Crossing,
  destination: ReturnType<typeof crossingDestination>['scene'],
  motion: boolean
) {
  const { level, runSeed } = state;
  const home = destination === 'Epilogue';

  const plan = crossingPlan(runSeed, level);
  const archive = ['ice', 'city', 'eclipse', 'fleet'].includes(route.vista);
  const echo = scene.add.image(0, 0, archive ? 'orbital' : 'transit', archive ? '2' : '0').setDepth(-4);
  const sight =
    route.vista === 'choir' || route.vista === 'reef' || route.vista === 'aurora'
      ? filmImage(scene, 3, -4)
      : scene.add.image(0, 0, 'orbital', '1').setDepth(-4);
  const portal = filmImage(scene, 4, -4).setTint(0xbe9dff);

  const objects = [echo, sight, portal];
  const glint = scene.add.image(0, 0, PARTICLE_ATLAS, PARTICLE.flare).setDepth(-3).setBlendMode(Phaser.BlendModes.ADD);
  const labels = [route.signal, route.sight, 'Fold in the starlight'];
  const stories = [route.echo, route.encounter, 'Space falls silent. A star is burning inside the ring.'];
  const calls: (Line | undefined)[] = [];
  if (storyFlight(state.voyage)) {
    if (level === 4) {
      calls[1] = 'counting';
      sight.setTexture('frontier', '0');
    }
    if (level === 6) {
      calls[0] = 'wreckLog';
      labels[0] = 'Bulwark • black box';
      echo.setTexture('frontier', '1').setAngle(-27);
      if (state.ferry === 'safe') {
        labels[1] = 'Lark';
        stories[1] = 'Small hands wave from the observation deck.';
        sight.setTexture('transit', '0').setTint(0xffe6a8);
      }
    }
    if (level === 8 && hasSurvey(state.passages ?? 0, surveyBit(4, 1))) {
      calls[1] = 'lights';
      sight.setTexture('frontier', '0');
    }
    if (level === 9) {
      calls[0] = 'foundry';
      labels[0] = 'Abandoned dock';
      echo.setTexture('frontier', '0');
    }
    if (level === 11 && hasSurvey(state.passages ?? 0, surveyBit(6, 0))) {
      labels[0] = 'Bulwark • drifting bow';
      stories[0] = 'The recorder key still opens the bridge. A map of the evacuation tunnels flickers to life.';
      echo.setTexture('frontier', '1').setAngle(39);
    }
    if (level === 12 && state.veyra === 'towed') {
      labels[0] = 'Peregrine repair dock';
      stories[0] = 'A new port engine. Veyra has painted your call sign on it.';
      echo.setTexture('transit', '1');
    }
  }
  const bridge = home && canBridge(state);
  let ending = resolution(state);
  if (home) {
    labels[0] = 'Cut the link';
    labels[1] = 'Stand watch';
  }
  let dwell = 0,
    approaching = -1;

  function hide() {
    glint.setVisible(false);
    for (const obj of objects) obj.setVisible(false);
  }
  hide();
  function update(
    elapsed: number,
    dt: number,
    px: number,
    py: number,
    view: ReturnType<typeof crossingView>,
    onDiscovery: (message: string, fold: boolean) => void
  ) {
    const { width: w, height: h } = scene.scale,
      unit = Math.min(w, h);
    for (let i = 0; i < plan.length; i++) {
      const point = plan[i],
        age = elapsed - point.start;
      const bit = surveyBit(level, i);
      const duration = i === 2 ? 6 : 11;
      // After choosing to stay, a second sweep can only add the bridge.
      if (home && i === 0 && ending.id === 'guardian' && !bridge) continue;
      if (age < 0 || age >= duration || hasSurvey(state.passages ?? 0, bit)) continue;
      const sx = w * point.x,
        sy = h * point.y;
      const close = Math.hypot((px - sx) / unit, (py - sy) / unit);
      const entrance = ease(age / 1.35) * ease((duration - age) / 1.35);
      const scale = (i === 2 ? 0.37 : 0.27) * unit * (motion ? 0.63 + (age / duration) * 0.68 : 1);
      const target = objects[i];
      target
        .setPosition(sx, sy)
        .setVisible(true)
        .setDisplaySize(scale, (scale * target.height) / target.width)
        .setAlpha(entrance);
      const resonance = Math.max(0, 1 - close / 0.56);
      glint
        .setPosition(sx, sy)
        .setDisplaySize(scale * (1 + resonance), scale * 0.39)
        .setTint(i === 2 ? 0xc99cff : route.colour)
        .setAlpha(entrance * (0.4 + resonance * 0.6))
        .setVisible(true);
      let caption =
        i === 2
          ? 'A gap in the stars. Take the detour?'
          : i === 0
            ? 'An unfamiliar signal.'
            : 'Something is moving out there.';
      let label = labels[i];

      let prompt = i === 2 ? 'Fly through the fold   ·   Optional' : 'Fly close to investigate   ·   Enter to dock';
      const near = close < 0.145 && age > 0.55;
      if (home) {
        const unite = bridge && ending.id !== 'home';
        if (unite) label = 'Join the skies';
        if (approaching !== i) {
          approaching = i;
          dwell = 0;
        }
        dwell = near ? dwell + dt : 0;
        caption = unite
          ? 'The fleet and the rays can keep both skies open.'
          : i === 0
            ? 'Sever the network after Kestrel escapes.'
            : 'Stay behind as the next keeper.';
        prompt =
          (near ? 'Hold position   ' + Math.min(100, Math.floor(dwell / 12)) + '%' : 'Fly close for 1.2 s') +
          '   ·   Dock for ' +
          ending.title;
      }
      if (near && (!home || dwell >= 1200)) {
        dwell = 0;
        label = '';
        const reward = collectContact(scene.registry, state, i);
        audioManager.playSfx('powerUpPickup');
        if (home) ending = resolution(state);
        let message = home ? ending.title + '   ·   ' + ending.line : stories[i] + '   +' + reward + ' CR';
        const line = calls[i];
        if (line && radioSetting.get() !== 'off') {
          message = story.script[line][1] + '   +' + reward + ' CR';
          audioManager.speech.play(line);
        }
        if (i === 2 && level === 5 && destination === 'PlanetIntermission') {
          message = story.script.relic[1] + '   +750 CR';
          audioManager.speech.play('relic');
        }
        if (!home && destination !== 'Victory' && i !== 2 && earnedLaunchShield(state))
          message += '   ·   +1 launch shield';
        onDiscovery(message, i === 2);
      }
      view.identify(label, point.x, point.y + (scale * 0.46) / h);
      return { caption, prompt, resonance };
    }
    view.identify('');
  }
  return {
    hide,
    update,
    get ending() {
      return ending;
    },
    reset() {
      dwell = 0;
    },
  };
}
