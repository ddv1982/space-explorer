import { createPanorama } from './shared/panorama';
import { story } from '@/config/story/catalog';
import Phaser from 'phaser';
import { getLevelConfig } from '@/config/LevelsConfig';
import { getBackgroundMotion } from '@/config/motionSettings';
import { surveysFound } from '@/config/expedition';
import { audioManager } from '@/systems/AudioManager';
import { getPlayerState } from '@/systems/PlayerState';
import { ease } from '@/systems/flight/passage';
import { Starfield } from '@/systems/parallax/Starfield';
import { PARTICLE_ATLAS, PARTICLE } from '@/systems/effects/particleTextureFactory';
import { h, mountUiLayer } from '@/ui/dom';
import { filmImage } from '@/systems/flight/filmSprites';
import { approachShip } from './passage/vista';
import { createPlanet, createSunlight } from './shared/orbit';
import { startRegisteredScene } from './sceneRegistry';

import { finalReply, resolution } from '@/systems/narrative/consequences';
import { signature } from './cinematics/radio';
import { radioSetting } from '@/config/story/chapters';

// Three bars per shot at 80 BPM.
const seconds = 9;
const credits = [
  ['Space Explorer   /   Created by', 'Douwe de Vries'],
  ['Original score   /   Space Explorer', 'The Far Side of Dawn'],
  ['Built with Phaser and Three.js', 'Voices by ElevenLabs'],
  ['To the pilot who brought us home', 'Thank you for flying.'],
];

export class EpilogueScene extends Phaser.Scene {
  constructor() {
    super('Epilogue');
  }
  create() {
    const state = getPlayerState(this.registry);
    const ending = resolution(state);
    const response = finalReply(state);
    const shots = [
      [ending.title, ending.line],
      ['Kestrel   /   Open channel', story.script[ending.reply][1]],
      response
        ? [story.voices[story.script[response][0]].name + '   /   Open channel', story.script[response][1]]
        : ['Lumen Gate   /   Home orbit', ending.last],
      ...credits,
    ];
    const guardian = ending.id === 'guardian',
      signal = ending.id === 'signal',
      joined = ending.id === 'dawn';
    const glide = getBackgroundMotion() === 'glide';
    const theme = getLevelConfig(1).music.stage;
    audioManager.startMusic({
      ...theme,
      tempo: 80,
      drums: undefined,
      noise: undefined,
      space: { reverb: 0.72, delay: 0.31 },
    });
    audioManager.setMusicIntensity(0.82);
    void audioManager.speech.preload(ending.reply);
    const stars = new Starfield(this, 0xc0eaff, -20);
    const cloud = this.add.image(0, 0, 'stellar-dust').setDepth(-22);
    const shell = createPlanet(this, state.level, -18, false, undefined, state.runSeed);
    const twin = joined ? createPlanet(this, 1, -17.5, true) : null;
    const earth = createPlanet(this, 1, -17);
    const traffic = createPanorama(this, 1, state.runSeed, -1);
    const dawn = createSunlight(this, 0xffdb9c, false);
    const gate = filmImage(this, 4, -9);
    const ship = approachShip(this, state.hull);
    const light = this.add.image(0, 0, PARTICLE_ATLAS, PARTICLE.flare).setBlendMode(Phaser.BlendModes.ADD).setDepth(-6);
    const fleet = Array.from({ length: 3 + surveysFound(state.rescues ?? 0) }, (_, i) =>
      this.add.image(0, 0, 'transit', i % 3 ? '1' : '0').setDepth(-5)
    );
    // The last formation is a portrait of this flight, including anyone who changed sides.
    const shipmate = (key: string, tint: number, frame: string) =>
      this.add.image(0, 0, key, frame).setDepth(-2).setTint(tint);
    const companions = [
      state.veyra === 'rescued' || state.veyra === 'towed' ? shipmate('player-ship', 0x84ffed, '4') : null,
      state.korven === 'ally' ? shipmate('fighter-texture', 0xffaf68, '1').setFlipY(true) : null,
      state.ferry === 'safe' ? shipmate('transit', 0xffe6a8, '0') : null,
    ];
    const ray = surveysFound(state.freed ?? 0) >= 2 ? filmImage(this, 3, -7) : null;
    const layer = mountUiLayer();
    const credit = h('small'),
      line = h('h1'),
      card = h('div', { className: 'end-title', 'aria-live': 'polite' }, credit, line);
    const skip = h('button', { className: 'crossing__action' }, 'Credits');
    const pause = h('button', { className: 'crossing__action' }, 'Pause');
    const root = h(
      'section',
      { className: 'epilogue', 'aria-label': ending.title },
      card,
      h('footer', {}, pause, skip)
    );
    layer.append(root);
    let elapsed = 0,
      previous = -1,
      paused = false,
      done = false,
      width = 0,
      height = 0;
    function toggle() {
      paused = !paused;
      pause.textContent = paused ? 'Resume' : 'Pause';
      skip.disabled = paused;
      pause.blur();
      audioManager.setPaused('gameplay', paused);
    }
    const advance = () => {
      if (paused || done) return;
      audioManager.speech.stop();
      if (elapsed < 3 * seconds) {
        elapsed = 3 * seconds;
        return;
      }
      done = true;
      startRegisteredScene(this, 'Victory');
    };
    function key(e: KeyboardEvent) {
      if (e.repeat) return;
      if (e.code === 'Escape') toggle();
      if (e.code === 'Enter' && !(e.target instanceof HTMLButtonElement)) advance();
    }
    skip.onclick = advance;
    pause.onclick = toggle;
    window.addEventListener('keydown', key);
    const draw = (_time: number, delta: number) => {
      if (done) return;
      if (!paused) elapsed += Math.min(100, delta) * 0.001;
      const cut = Math.floor(elapsed / seconds);
      if (cut >= shots.length) {
        advance();
        return;
      }
      const { width: w, height: h } = this.scale;
      if (!w || !h) return;
      if (width !== w || height !== h) {
        width = w;
        height = h;
        stars.resize(w, h);
      }
      const u = Math.min(w, h),
        wide = w > h;
      if (glide && !paused) stars.scroll(delta * 0.72);
      if (previous !== cut) {
        previous = cut;
        audioManager.speech.stop();
        if (cut === 1) {
          audioManager.speech.play(ending.reply);
          if (response) void audioManager.speech.preload(response);
        }
        if (cut === 2 && response) audioManager.speech.play(response);
        if (cut === 3) audioManager.startMusic('ambient');
        [credit.textContent, line.textContent] = shots[cut];
        if (cut < 3 && radioSetting.get() === 'full')
          signature(
            cut === 2 && response ? story.script[response][0] : (['architect', 'elara', 'echo'] as const)[cut],
            0.31
          );
        if (cut === 6 && state.voyage?.mode === 'plus') line.textContent = 'The gate remembers your name.';
        skip.textContent = cut < 3 ? 'Credits' : 'Skip credits';
        const root = [-5, 2, 4, -1, 0, 7, 12][cut];
        audioManager.playDiscoveryNote(root, 0.62);
        if (cut >= 3) {
          audioManager.playDiscoveryNote(root - 24, 0.42, 0.25);
          audioManager.playDiscoveryNote(root - 5, 0.31, 1.58);
          audioManager.playDiscoveryNote(root, 0.2, 2.25, 'triangle');
        }
      }
      const t = elapsed / seconds - cut;
      const p = glide ? ease(t) : 0.5;
      const fade = ease(t * 7) * ease((1 - t) * 7);
      card.style.opacity = String(fade);
      this.cameras.main.setAlpha(fade);
      const cx = w * (wide ? 0.72 : 0.5),
        cy = h * (wide ? 0.48 : 0.35);
      const size = Math.max(w, 1.5 * h);
      cloud
        .setPosition(w * 0.5, h * 0.5)
        .setDisplaySize(size, size / 1.5)
        .setTint(cut < 2 ? 0xffaf7b : 0x96cfff);
      const d = u * (cut === 0 ? 1.52 - 0.56 * p : cut === 2 ? 1.2 + 0.63 * p : 0.87 + 0.17 * p);
      const x = cx + d * (cut === 4 ? -0.07 : 0.23),
        y = cy + d * (cut === 4 ? 0.54 : 0.26);
      shell?.(x, y, d, 0xffebce, cut < 2 ? 1 : 0, paused ? 0 : delta);
      earth?.(x, y, d, 0xc0deff, cut < 2 ? 0 : 1, paused ? 0 : delta);
      twin?.(cx - u * 0.29, cy - u * 0.19, u * (0.32 + 0.17 * p), 0xd6faff, cut < 2 ? 0.98 : 0, paused ? 0 : delta);
      traffic(p, cut < 2 ? 0 : 0.62 * fade);
      dawn.update(x, y, d, 0.98);
      light
        .setPosition(x - d * 0.432, y - d * 0.25)
        .setDisplaySize(u * (1.12 + p * 0.64), u * 0.23)
        .setAlpha(0.72);
      const ring = u * (cut === 4 ? 1.46 - 0.47 * p : 0.38 + p * 0.52);
      gate
        .setVisible(cut === 1 || cut === 4)
        .setPosition(cx, cy)
        .setDisplaySize(ring, ring * 0.8)
        .setAlpha(signal && cut === 1 ? 1 - p : 1)
        .setTint(joined ? 0xffdb9c : 0xffffff)
        .setAngle(p * 9);
      ray
        ?.setVisible(cut === 1 || cut === 6)
        .setPosition(cx + u * (0.29 - 0.53 * p), cy - u * 0.19)
        .setAngle(-25)
        .setDisplaySize(u * 0.59, u * 0.59);
      fleet.forEach((v, i) => {
        const z = (i + 1) / (fleet.length + 1),
          side = i % 2 ? 1 : -1;
        const scale = u * (0.045 + 0.15 * z) * (1 - 0.36 * p);
        v.setVisible(cut !== 0 && cut !== 4)
          .setPosition(cx + side * u * (0.11 + z * 0.35), cy + u * (0.05 + z * 0.28 - 0.22 * p))
          .setDisplaySize(scale, scale * 0.83)
          .setAngle(side * 12);
      });
      companions.forEach((v, i) => {
        if (!v) return;
        const span = u * (i === 2 ? 0.17 : 0.105);
        v.setVisible(cut === 2 || cut === 6)
          .setPosition(
            cx + u * (i === 2 ? 0 : (i === 0 ? -1 : 1) * 0.2),
            cy - u * (i === 2 ? 0.18 : 0.055) - u * p * 0.15
          )
          .setDisplaySize(span, (span * v.height) / v.width);
      });
      const fly = !guardian && (cut === 6 || cut === 1);
      ship.place(
        cx,
        cy + u * (0.26 - p * (fly ? 0.37 : 0.11)),
        u * (fly ? 0.54 - 0.49 * p : cut === 5 ? 0.15 + 0.08 * p : 0.26 + 0.19 * p),
        glide ? 0.24 * (1 - p) : 0,
        0.49,
        guardian && cut >= 2 ? 0 : 1
      );
    };
    this.events.on(Phaser.Scenes.Events.UPDATE, draw);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.events.off(Phaser.Scenes.Events.UPDATE, draw);
      window.removeEventListener('keydown', key);
      if (paused) audioManager.setPaused('gameplay', false);
      audioManager.speech.clear();
      stars.destroy();
      layer.remove();
    });
  }
}
