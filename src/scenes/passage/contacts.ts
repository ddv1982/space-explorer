import { flightX } from '@/utils/flightFrame';
import Phaser from 'phaser';
import { surveySignal } from '../shared/surveySignal';
import { contactRecords } from '@/systems/narrative/flightLog';
import { radioSetting } from '@/config/story/chapters';
import { storyFlight } from '@/systems/expedition/modes';
import { story } from '@/config/story/catalog';
import type { Crossing } from '@/config/crossings';
import { surveyBit, hasSurvey } from '@/config/expedition';
import { audioManager } from '@/systems/AudioManager';
import type { crossingDestination } from '@/systems/expedition/progression';
import { collectContact, earnedLaunchShield } from '@/systems/expedition/rewards';
import type { PlayerStateData } from '@/systems/PlayerState';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';
import { ease, crossingPlan } from '@/systems/flight/passage';
import { filmImage } from '@/systems/flight/filmSprites';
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
  const signal = surveySignal(scene, -3);
  const { labels, stories, calls, wake } = contactRecords(state, level);
  if (state.ferry === 'safe' && level === 6) {
    // Let the ferry answer immediately, while preserving the original reward bits.
    [plan[0].start, plan[1].start] = [plan[1].start, plan[0].start];
  }
  const archive = ['ice', 'city', 'eclipse', 'fleet'].includes(route.vista);
  const echo = scene.add.image(0, 0, archive ? 'orbital' : 'transit', archive ? '2' : '0').setDepth(-4);
  const receiver = route.vista === 'choir' || route.vista === 'reef' || route.vista === 'aurora';
  const sight = scene.add.image(0, 0, 'orbital', receiver ? '2' : '1').setDepth(-4);
  const portal = filmImage(scene, 4, -4).setTint(0xbe9dff);

  const objects = [echo, sight, portal];
  const glint = scene.add.image(0, 0, PARTICLE_ATLAS, PARTICLE.flare).setDepth(-3).setBlendMode(Phaser.BlendModes.ADD);
  if (storyFlight(state.voyage)) {
    if (level === 4 || calls[1] === 'lights') sight.setTexture('frontier', '0');
    if (level === 6) {
      echo.setTexture('frontier', '1').setAngle(-27);
      if (state.ferry === 'missing') sight.setTexture('frontier', '0').setTint(0x88785d);
      if (state.ferry === 'safe') sight.setTexture('transit', '0').setTint(0xffe6a8);
    }
    if (level === 11 && hasSurvey(state.passages ?? 0, surveyBit(6, 0))) echo.setTexture('frontier', '1').setAngle(39);
    if (level === 12 && state.veyra === 'towed') echo.setTexture('transit', '1');
  }
  let dwell = 0,
    approaching = -1;
  let cue = '',
    x = 0,
    y = 0,
    size = 0,
    labelX = 0,
    labelY = 0;

  function hit(px: number, py: number, pad = 0) {
    const reach = Math.max(24, size * 0.53) + pad;
    return cue &&
      ((Math.abs(px - x) <= reach && Math.abs(py - y) <= reach) ||
        (Math.abs(px - labelX) <= 84 + pad && Math.abs(py - labelY) <= 22 + pad))
      ? cue
      : '';
  }

  function hide() {
    cue = '';
    signal.hide();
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
      if (age < 0 || age >= duration || hasSurvey(state.passages ?? 0, bit)) continue;
      const sx = flightX(scene.scale, point.x),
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
      if (!home && age > 0.3) signal.show(sx, sy - scale * 0.38, age - 0.3, motion, wake && i === 0 ? scale * 0.84 : 0);
      let caption =
        i === 2
          ? 'A gap in the stars. Take the detour?'
          : i === 0
            ? wake
              ? 'The same three notes. Two ships passed this way.'
              : 'An unfamiliar signal.'
            : state.ferry === 'safe' && level === 6
              ? 'Lark is calling from the far side.'
              : 'Something is moving out there.';
      let label = labels[i];

      let prompt = i === 2 ? 'Fly through the fold   ·   Optional' : 'Fly close to scan';
      const near = close < 0.145 && age > 0.55;
      if (home) {
        if (approaching !== i) {
          approaching = i;
          dwell = 0;
        }
        dwell = near ? dwell + dt : 0;
        caption = stories[i];
        prompt = near
          ? 'Hold position   ' + Math.min(100, Math.floor(dwell / 12)) + '%'
          : 'Fly close to listen  ·  1.2 s';
      }
      if (near && (!home || dwell >= 1200)) {
        dwell = 0;
        const labelName = label;
        label = '';
        const reward = collectContact(scene.registry, state, i);
        audioManager.playSfx('powerUpPickup');
        if (home) prompt = 'Message received';
        let message = home ? labelName + '   +' + reward + ' CR' : stories[i] + '   +' + reward + ' CR';
        const line = calls[i];
        if (line && radioSetting.get() !== 'off') {
          message = story.script[line][1] + '   +' + reward + ' CR';
          audioManager.speech.play(line);
        }
        if (i === 2 && level === 5 && destination === 'PlanetIntermission' && radioSetting.get() !== 'off') {
          message = story.script.relic[1] + '   +750 CR';
          audioManager.speech.play('relic');
        }
        if (!home && destination !== 'Victory' && i !== 2 && earnedLaunchShield(state))
          message += '   ·   +1 launch shield';
        onDiscovery(message, i === 2);
      }
      x = sx;
      y = sy;
      size = scale;
      labelX = Math.max(86, Math.min(w - 86, sx));
      const bottom = h - (w < 560 ? 176 : h < 460 ? 100 : 130);
      const below = sy + scale * 0.46 + 18;
      const above = sy - scale * 0.46 - 24;
      const crowded = Math.abs(labelX - px) < 86 + unit * 0.1 && Math.abs(below - py) < 22 + unit * 0.08;
      labelY = (below > bottom || crowded) && above > 78 ? above : Math.min(bottom, below);
      cue = label && label + ' · ' + prompt;
      view.identify(label, labelX, labelY);
      return { caption, prompt, resonance };
    }
    view.identify('');
  }
  return {
    hit,
    hide,
    update,
    reset() {
      dwell = 0;
    },
  };
}
