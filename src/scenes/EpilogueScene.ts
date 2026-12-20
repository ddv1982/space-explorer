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
import { filmButtons, relabel } from '@/ui/cinematic';
import { h, mountUiLayer } from '@/ui/dom';
import { filmImage } from '@/systems/flight/filmSprites';
import { approachShip } from './passage/vista';
import { createPlanet, createSunlight } from './shared/orbit';
import type { RunScoreResult } from '@/config/personalBest';
import { advanceScene } from './sceneRegistry';

import { returnFlight } from '@/systems/narrative/returnFlight';
import { closingShots } from '@/systems/narrative/epilogue';
import { resolution } from '@/systems/narrative/consequences';
import { signature } from './cinematics/radio';
import { radioSetting } from '@/config/story/chapters';
import { homeward } from './epilogue';

// Three bars per shot at 80 BPM.
const seconds = 9;
export class EpilogueScene extends Phaser.Scene {
  constructor() {
    super('Epilogue');
  }
  create(result: RunScoreResult) {
    if (radioSetting.get() === 'off') {
      void advanceScene(this, 'Victory', result);
      return;
    }
    const state = getPlayerState(this.registry);
    const ending = resolution(state);
    const shots = closingShots(state);
    const shore = homeward(this, shots);
    const { credits } = story;
    const history = returnFlight(state);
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
    const fleet = Array.from({ length: 3 + history.guides + surveysFound(state.rescues ?? 0) }, (_, i) =>
      this.add.image(0, 0, 'transit', i % 3 ? '1' : '0').setDepth(-5)
    );
    // The last formation is a portrait of this flight, including anyone who changed sides.
    const shipmate = (key: string, tint: number, frame: string) =>
      this.add.image(0, 0, key, frame).setDepth(-2).setTint(tint);
    const companions = [
      history.veyra ? shipmate('player-ship', 0x84ffed, '4') : null,
      history.korven ? shipmate('fighter-texture', 0xffaf68, '1').setFlipY(true) : null,
      history.ferry ? shipmate('transit', 0xffe6a8, '0') : null,
    ];
    const ray = history.family ? filmImage(this, 3, -7) : null;
    const newcomer = guardian ? filmImage(this, 1, -2).setTint(0x9fe5ff).setVisible(false) : null;
    const berth = state.ferry === 'missing' ? this.add.graphics().setDepth(-2) : null;
    // Only the orbit exists at this point. Shore images join later,
    // when the requested view has finished streaming.
    const orbit = this.children.list.slice();
    let covered = false;
    const layer = mountUiLayer();
    const credit = h('small'),
      line = h('h1'),
      card = h('div', { className: 'end-title', 'aria-live': 'polite' }, credit, line);
    let elapsed = 0,
      previous = -1,
      paused = false,
      done = false,
      width = 0,
      height = 0;
    const advance = () => {
      if (paused || done) return;
      audioManager.speech.stop();
      if (elapsed < shots.length * seconds) {
        elapsed = shots.length * seconds;
        return;
      }
      done = true;
      void advanceScene(this, 'Victory', result);
    };
    const buttons = filmButtons(layer, 'Credits', advance, (active) => {
      paused = active;
      audioManager.setPaused('gameplay', active);
    });
    layer.append(
      h(
        'section',
        { className: 'epilogue', 'aria-label': ending.title },
        card,
        h('footer', {}, buttons.freeze, buttons.skip)
      )
    );
    const draw = (_time: number, delta: number) => {
      if (done) return;
      if (!paused) elapsed += Math.min(100, delta) * 0.001;
      const cut = Math.floor(elapsed / seconds);
      const shot = shots[cut];
      const creditIndex = cut - shots.length;
      const view = shot?.view;
      const silent = view === 'silent';
      const future = view === 'future';
      const watch = view === 'watch';
      const relay = view === 'dawn';
      const warning = view === 'warning';
      const origin = view === 'origin';
      const farSide = cut < 2 || watch || relay || warning;
      if (creditIndex >= credits.length) {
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
      if (previous !== cut) {
        previous = cut;
        audioManager.speech.stop();
        if (shot) {
          credit.textContent = shot.label;
          line.textContent = shot.text;
          if (silent) audioManager.stopMusic();
          if (future) audioManager.startMusic(theme);
          if (shot.voice) {
            audioManager.speech.play(shot.voice);
            if (!silent && radioSetting.get() === 'full') signature(story.script[shot.voice][0], 0.31);
          }
          const next = shots[cut + 1]?.voice;
          if (next) void audioManager.speech.preload(next);
          if (shot.level) {
            story.harbour.shores[shot.level - 1].chord.forEach((note, i) =>
              audioManager.playDiscoveryNote(note, 0.38, i * 0.375)
            );
          } else if (!silent) audioManager.playDiscoveryNote([-5, 2, 4, 0][cut % 4], 0.62);
        } else {
          if (creditIndex === 0) audioManager.startMusic('ambient');
          [credit.textContent, line.textContent] = credits[creditIndex];
          if (creditIndex === 3 && state.voyage?.mode === 'plus') line.textContent = 'The gate remembers your name.';
          relabel(buttons.skip, 'Skip credits');
          const root = [-1, 0, 7, 12][creditIndex];
          audioManager.playDiscoveryNote(root, 0.62);
          audioManager.playDiscoveryNote(root - 24, 0.42, 0.25);
          audioManager.playDiscoveryNote(root - 5, 0.31, 1.58);
          audioManager.playDiscoveryNote(root, 0.2, 2.25, 'triangle');
        }
      }
      const t = elapsed / seconds - cut;
      const p = glide ? ease(t) : 0.5;
      const landed = shore(shot?.level, p, glide ? t * seconds : 0);
      const fade = ease(t * 7) * ease((1 - t) * 7);
      card.style.opacity = String(fade);
      const camera = this.cameras.main;
      camera.setAlpha(silent ? 0 : fade);
      if (covered !== landed) {
        covered = landed;
        for (const actor of orbit) actor.cameraFilter = covered ? camera.id : 0;
      }
      if (covered) return;
      if (glide && !paused) stars.scroll(delta * 0.72);
      const cx = w * (wide ? 0.72 : 0.5),
        cy = h * (wide ? 0.48 : 0.35);
      const size = Math.max(w, 1.5 * h);
      cloud
        .setPosition(w * 0.5, h * 0.5)
        .setDisplaySize(size, size / 1.5)
        .setTint(farSide ? 0xffaf7b : 0x96cfff);
      const d = u * (cut === 0 ? 1.52 - 0.56 * p : cut === 2 ? 1.2 + 0.63 * p : 0.87 + 0.17 * p);
      const x = cx + d * (creditIndex === 1 ? -0.07 : 0.23),
        y = cy + d * (creditIndex === 1 ? 0.54 : 0.26);
      const dt = glide && !paused ? delta : 0;
      shell?.(x, y, d, 0xffebce, farSide ? 1 : 0, dt);
      earth?.(x, y, d, 0xc0deff, farSide ? 0 : 1, dt);
      twin?.(cx - u * 0.29, cy - u * 0.19, u * (0.32 + 0.17 * p), 0xd6faff, farSide ? 0.98 : 0, dt);
      traffic(p, farSide || future ? 0 : 0.62 * fade);
      dawn.update(x, y, d, 0.98);
      light
        .setPosition(x - d * 0.432, y - d * 0.25)
        .setDisplaySize(u * (1.12 + p * 0.64), u * 0.23)
        .setAlpha(0.72);
      const ring = u * (creditIndex === 1 ? 1.46 - 0.47 * p : 0.38 + p * 0.52);
      gate
        .setVisible(cut === 1 || warning || origin || watch || future || relay || (!signal && creditIndex === 1))
        .setPosition(cx, cy)
        .setDisplaySize(ring, ring * 0.8)
        .setAlpha(signal && cut === 1 ? 1 - p : 1)
        .setTint(joined ? 0xffdb9c : 0xffffff)
        .setAngle(p * 9);
      ray
        ?.setVisible(cut === 1 || relay || creditIndex === 3)
        .setPosition(cx + u * (0.29 - 0.53 * p), cy - u * 0.19)
        .setAngle(-25)
        .setDisplaySize(u * 0.59, u * 0.59);
      newcomer
        ?.setVisible(future)
        .setPosition(cx, cy + u * (0.39 - 0.32 * p))
        .setDisplaySize(u * 0.23, u * 0.23);
      berth?.clear();
      if (berth && view === 'harbour') {
        // Leave the school ferry's place open between the escorts.
        const y = cy - u * (0.18 + p * 0.15);
        for (const sign of [-1, 1]) {
          berth.lineStyle(2, 0xffe6a8, 0.7).lineBetween(cx + sign * u * 0.045, y, cx + sign * u * 0.08, y);
        }
      }
      fleet.forEach((v, i) => {
        const z = (i + 1) / (fleet.length + 1),
          side = i % 2 ? 1 : -1;
        const scale = u * (0.045 + 0.15 * z) * (1 - 0.36 * p);
        v.setVisible(cut !== 0 && creditIndex !== 1 && !watch && !future && !origin && !warning)
          .setPosition(cx + side * u * (0.11 + z * 0.35), cy + u * (0.05 + z * 0.28 - 0.22 * p))
          .setDisplaySize(scale, scale * 0.83)
          .setAngle(side * 12);
      });
      companions.forEach((v, i) => {
        if (!v) return;
        const span = u * (i === 2 ? 0.17 : 0.105);
        v.setVisible(view === 'harbour' || relay || creditIndex === 3)
          .setPosition(
            cx + u * (i === 2 ? 0 : (i === 0 ? -1 : 1) * 0.2),
            cy - u * (i === 2 ? 0.18 : 0.055) - u * p * 0.15
          )
          .setDisplaySize(span, (span * v.height) / v.width);
      });
      const fly = origin || (!guardian && (creditIndex === 3 || cut === 1));
      ship.place(
        cx,
        cy + u * (0.26 - p * (fly ? 0.37 : 0.11)),
        u * (fly ? 0.54 - 0.49 * p : creditIndex === 2 ? 0.15 + 0.08 * p : 0.26 + 0.19 * p),
        glide ? (watch ? -0.75 * p : 0.24 * (1 - p)) : 0,
        0.49,
        warning || (guardian && cut >= 2 && !watch && !origin) ? 0 : 1
      );
    };
    this.events.on(Phaser.Scenes.Events.UPDATE, draw);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.events.off(Phaser.Scenes.Events.UPDATE, draw);
      buttons.destroy();
      if (paused) audioManager.setPaused('gameplay', false);
      audioManager.speech.clear();
      stars.destroy();
      layer.remove();
    });
  }
}
