import { surveyBit, hasSurvey } from '@/config/expedition';
import Phaser from 'phaser';
import { CROSSINGS, FLIGHT_SECONDS, ANOMALY_SECONDS, crossingPlan } from '@/config/crossings';
import { crossingDestination, finishCrossing } from '@/systems/expedition/progression';
import { earnedLaunchShield } from '@/systems/expedition/rewards';
import { getLevelConfig } from '@/config/LevelsConfig';
import { audioManager } from '@/systems/AudioManager';
import { getPlayerState, setRunSummary, updatePlayerState } from '@/systems/PlayerState';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';
import { ease } from '@/systems/flight/passage';
import { queuePlanetPortrait } from './planetIntermission/planetPortraits';
import { startRegisteredScene } from './sceneRegistry';
import { collapsingSails } from './passage/escape';
import { createPilot } from './passage/pilot';
import { crossingView } from './passage/view';
import { createVista, approachShip, filmImage, queueFilm } from './passage/vista';

import { opening, radioSetting, script as lines } from '@/config/story/chapters';
import { resolution, canBridge } from '@/systems/narrative/consequences';
import { chapterFilm } from './cinematics/chapters';
import { dialogue } from './cinematics/radio';

const theme = [-5, 2, 4, -1, 0];
const INTRO_SECONDS = 35;
const DOCK_SECONDS = 2.8;

export class PrologueScene extends Phaser.Scene {
  constructor() {
    super('Prologue');
  }
  preload() {
    queueFilm(this);
  }
  create() {
    const vista = createVista(this, 1, CROSSINGS[0], 0);
    const ship = approachShip(this);
    const fold = filmImage(this, 4, 0);
    let elapsed = 0,
      stopped = false,
      done = false;
    const skip = () => {
      if (done || stopped) return;
      done = true;
      startRegisteredScene(this, 'Game');
    };
    const view = crossingView('The last transmission', 'Skip intro', skip, (paused) => {
      stopped = paused;
      audioManager.setPaused('gameplay', paused);
    });
    audioManager.startMusic('ambient');
    const script = dialogue(opening, INTRO_SECONDS, view.speak);
    const draw = (_time: number, delta: number) => {
      if (stopped || done) return;
      elapsed += Math.min(delta, 100) / 1000;
      const t = elapsed / script.seconds;
      if (t >= 1) {
        skip();
        return;
      }
      const { width: w, height: h } = this.scale,
        span = Math.min(w, h);
      vista.draw(delta, t, false, true);
      script.update(elapsed);
      const close = ease((t - 0.48) / 0.12),
        launch = ease((t - 0.73) / 0.27);
      const radius = span * (vista.motion ? 0.24 + 0.55 * ease(t * 2) : 0.55);
      fold
        .setVisible(t < 0.73)
        .setPosition(w * 0.4, h * 0.39)
        .setDisplaySize(radius, radius * 0.8)
        .setAlpha(ease(t * 4) * (1 - ease((t - 0.55) / 0.12)))
        .setRotation(vista.motion ? t * 0.45 : 0);
      if (t < 0.73) {
        ship.place(
          w * 0.4,
          h * (vista.motion ? 0.62 - 0.23 * close : 0.53),
          span * (vista.motion ? 0.32 * (1 - close) : 0.27),
          0,
          0.38,
          1 - close
        );
      } else
        ship.place(w * 0.5, h * 0.56, span * (vista.motion ? 0.49 - 0.3 * launch : 0.34), 0, 0.6, ease(launch * 5));
      view.progress(t);
    };
    this.events.on(Phaser.Scenes.Events.UPDATE, draw);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.events.off(Phaser.Scenes.Events.UPDATE, draw);
      view.destroy();
      if (stopped) audioManager.setPaused('gameplay', false);
    });
  }
}

/** A safe, steerable leg with its own clock. Nothing here enters the combat pools. */
export class PassageScene extends Phaser.Scene {
  constructor() {
    super('Passage');
  }
  preload() {
    const state = getPlayerState(this.registry);
    const { level } = state;
    queueFilm(this);
    queuePlanetPortrait(this, level);
    queuePlanetPortrait(this, crossingDestination(state).planet);
  }

  create() {
    const state = getPlayerState(this.registry);
    const { level, runSeed } = state;
    const route = CROSSINGS[level - 1];
    // Warm the next sky during free flight. Game still requests it on a cache miss.
    const destination = crossingDestination(state);
    const dailyEnd = destination.scene === 'Victory';
    const home = destination.scene === 'Epilogue';
    const next = destination.scene === 'Game';
    const sky = 'nebula-' + destination.planet;
    if (!dailyEnd && !home && !this.textures.exists(sky)) {
      this.load.image(sky, '/assets/planets/' + sky + '.webp');
      this.load.start();
    }
    const plan = crossingPlan(runSeed, level);
    const vista = createVista(this, level, route, runSeed, destination.planet);
    const pilot = createPilot(this);
    const ship = approachShip(this);
    const station = filmImage(this, 4, -2);
    const archive = ['ice', 'city', 'eclipse', 'fleet'].includes(route.vista);
    const echo = this.add.image(0, 0, archive ? 'orbital' : 'transit', archive ? '2' : '0').setDepth(-4);
    const sight =
      route.vista === 'choir' || route.vista === 'reef' || route.vista === 'aurora'
        ? filmImage(this, 3, -4)
        : this.add.image(0, 0, 'orbital', '1').setDepth(-4);
    const portal = filmImage(this, 4, -4).setTint(0xbe9dff);
    for (const obj of [echo, sight, portal, station]) obj.setVisible(false);
    const objects = [echo, sight, portal];
    const glint = this.add
      .image(0, 0, PARTICLE_ATLAS, PARTICLE.flare)
      .setVisible(false)
      .setDepth(-3)
      .setBlendMode(Phaser.BlendModes.ADD);
    const labels = [route.signal, route.sight, 'Fold in the starlight'];
    const stories = [route.echo, route.encounter, 'Space falls silent. A star is burning inside the ring.'];
    const bridge = home && canBridge(state);
    let ending = resolution(state);
    if (home) {
      labels[0] = 'Cut the link';
      labels[1] = 'Stand watch';
    }
    let dwell = 0,
      approaching = -1;
    const escape = home ? collapsingSails(this, vista.motion) : null;
    let escaping = !!escape;
    let elapsed = 0,
      secret = 0,
      docking = 0,
      stopped = false,
      done = false;
    let message = '',
      messageUntil = 0,
      nextNote = 0,
      note = 0,
      clock = 0;
    audioManager.startMusic('ambient');
    const finish = () => {
      if (stopped || done) return;
      done = true;
      const target = finishCrossing(this.registry, state);
      startRegisteredScene(this, target === 'Epilogue' && radioSetting.get() === 'off' ? 'Victory' : target);
    };
    const enterOrbit = () => {
      this.input.keyboard?.resetKeys();
      escaping = false;
      elapsed = 0;
      escape?.(12, 0, 0);
      view.title(route.name);
      view.action('Return home');
      audioManager.startMusic('ambient');
    };
    let film = chapterFilm(this, state, vista, ship, (line) => view.speak(line));
    const dock = () => {
      if (done || stopped) return;
      if (film) {
        film.finish();
        film = undefined;
        this.input.keyboard?.resetKeys();
        view.title(route.name);
        view.action('Dock now');
        return;
      }
      if (escaping) return enterOrbit();
      audioManager.speech.stop();
      if (docking > 0 || !vista.motion) {
        finish();
        return;
      }
      docking = 0.001;
      view.extend(false);
      view.identify('');
      view.title(home ? 'Homeward' : 'Docking approach');
      view.action('Skip');
      audioManager.playDiscoveryNote(7, 0.85);
    };
    const view = crossingView(
      film?.title ?? (escaping ? 'Escape the cradle' : route.name),
      film
        ? 'Skip scene'
        : escaping
          ? 'Skip escape'
          : home
            ? 'Return home'
            : dailyEnd
              ? 'Finish daily'
              : next
                ? 'Next sector'
                : 'Dock now',
      dock,
      (paused) => {
        // A focused button can consume the release of a held direction.
        this.input.keyboard?.resetKeys();
        stopped = paused;
        audioManager.setPaused('gameplay', paused);
      },
      () => {
        elapsed = 0;
        dwell = 0;
        message = 'Another sweep. You can dock at any time.';
        messageUntil = clock + 3;
      }
    );
    const underWay = 'Steer with WASD, arrows or drag   ·   Enter to dock';
    if (escaping) audioManager.startMusic(getLevelConfig(1).music.stage);
    const landing =
      level === 10
        ? 'Kestrel   /   “We can still reach them.”'
        : 'The guns have fallen silent. Explore at your own pace.';
    const step = (_time: number, delta: number) => {
      if (stopped || done) return;
      const dt = Math.min(100, delta);
      const { width: w, height: h } = this.scale,
        unit = Math.min(w, h);
      if (!w || !h) return;
      if (film) {
        const progress = film.draw(dt);
        view.progress(progress);
        if (progress === 1) dock();
        return;
      }
      clock += dt / 1000;
      const sail = unit * 0.23;
      if (docking > 0) {
        docking += dt / 1000;
        const t = ease(docking / DOCK_SECONDS);
        if (t === 1) {
          finish();
          return;
        }
        for (const object of objects) object.setVisible(false);
        glint.setVisible(false);
        vista.draw(dt, elapsed / FLIGHT_SECONDS, false, false, state.passages);
        const diameter = Math.min(1216, unit * (0.36 + t * 1.76));
        station
          .setPosition(w * 0.5, h * 0.43)
          .setDisplaySize(diameter, diameter * 0.8)
          .setVisible(true)
          .setAlpha(ease(t * 6));
        ship.place(
          w * Phaser.Math.Linear(pilot.x, 0.5, t),
          h * Phaser.Math.Linear(pilot.y, 0.43, t),
          sail * (1 - 0.82 * t),
          0,
          0.56,
          1 - ease((t - 0.86) / 0.14)
        );
        view.say(
          home
            ? ending.line
            : dailyEnd
              ? 'Daily route complete.'
              : next
                ? 'Resupply complete. Returning to flight.'
                : 'Docking clamps ready. Welcome aboard.',
          getLevelConfig(level).planetName
        );
        view.progress(t);
        return;
      }
      pilot.move(dt);
      if (escaping && escape) {
        elapsed += dt / 1000;
        if (elapsed >= 12) return enterOrbit();
        vista.draw(dt, 0, false, false, state.passages);
        ship.place(pilot.x * w, pilot.y * h, sail, vista.motion ? pilot.roll : 0, 0.8);
        if (escape(elapsed, pilot.x, pilot.y)) {
          state.score += 250;
          message = 'Clear passage   +250';
          messageUntil = clock + 1;
        }
        view.say(
          clock < messageUntil ? message : 'Slip between the solar sails.',
          'Steer through the gaps for a bonus'
        );
        view.progress(elapsed / 12);
        return;
      }
      if (secret > 0) {
        secret = Math.max(0, secret - dt / 1000);
        if (!secret) {
          view.title(route.name);
          message = 'The passage opens again.';
          messageUntil = clock + 3;
        }
      } else elapsed += dt / 1000;
      if (elapsed >= FLIGHT_SECONDS) {
        dock();
        return;
      }
      const t = elapsed / FLIGHT_SECONDS;
      const px = pilot.x * w,
        py = pilot.y * h;
      vista.draw(dt, secret ? 1 - secret / ANOMALY_SECONDS : t, secret > 0, false, state.passages);
      ship.place(px, py, sail * (0.7 + pilot.y * 0.47), vista.motion ? pilot.roll : 0, 0.32 + (1 - pilot.y) * 0.25);
      station
        .setVisible(!secret && elapsed > 34)
        .setPosition(w * 0.5, h * 0.43)
        .setAlpha(ease((elapsed - 34) / 4))
        .setDisplaySize(unit * 0.36, unit * 0.288);
      glint.setVisible(false);
      for (const object of objects) object.setVisible(false);
      view.extend(elapsed > 34);
      let caption = home ? ending.line : landing;
      let prompt = home ? 'Dock for ' + ending.title + '   ·   Fly on to choose' : underWay;
      let resonance = 0;
      let label = '',
        labelX = 0,
        labelY = 0;
      if (secret > 0) {
        caption = 'An artificial sun. No motion. No transmissions.';
        prompt = 'Uncharted region   ·   Returning in ' + Math.ceil(secret) + ' s';
        resonance = 0.7;
      } else if (elapsed > 34) {
        caption = home
          ? ending.line
          : next || dailyEnd
            ? 'The crossing is clear.'
            : 'The hangar is open. Your crew is waiting.';
        prompt = 'Dock in ' + Math.ceil(FLIGHT_SECONDS - elapsed) + ' s   ·   R to stay';
      } else {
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
          const scale = (i === 2 ? 0.37 : 0.27) * unit * (vista.motion ? 0.63 + (age / duration) * 0.68 : 1);
          const target = objects[i];
          target
            .setPosition(sx, sy)
            .setVisible(true)
            .setDisplaySize(scale, (scale * target.height) / target.width)
            .setAlpha(entrance);
          resonance = Math.max(0, 1 - close / 0.56);
          glint
            .setPosition(sx, sy)
            .setDisplaySize(scale * (1 + resonance), scale * 0.39)
            .setTint(i === 2 ? 0xc99cff : route.colour)
            .setAlpha(entrance * (0.4 + resonance * 0.6))
            .setVisible(true);
          caption =
            i === 2
              ? 'A gap in the stars. Take the detour?'
              : i === 0
                ? 'An unfamiliar signal.'
                : 'Something is moving out there.';
          label = labels[i];
          labelX = point.x;
          labelY = point.y + (scale * 0.46) / h;
          prompt = i === 2 ? 'Fly through the fold   ·   Optional' : 'Fly close to investigate   ·   Enter to dock';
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
            const reward = i === 2 ? 750 : 350;
            state.passages = (state.passages ?? 0) + bit;
            state.score += reward;
            updatePlayerState(this.registry, { passages: state.passages, score: state.score });
            setRunSummary(this.registry, { finalScore: state.score });
            audioManager.playSfx('powerUpPickup');
            if (home) ending = resolution(state);
            message = home ? ending.title + '   ·   ' + ending.line : stories[i] + '   +' + reward + ' CR';
            if (!home && !dailyEnd && i !== 2 && earnedLaunchShield(state)) message += '   ·   +1 launch shield';
            messageUntil = clock + 4.8;
            if (i === 2) {
              secret = ANOMALY_SECONDS;
              if (level === 5 && !next && !dailyEnd) {
                message = lines.relic[1] + '   +750 CR';
                audioManager.speech.play('relic');
              }
              audioManager.playDiscoveryNote(-24, 0.5);
              audioManager.playDiscoveryNote(7.13, 0.14, 0.08, 'triangle');
              audioManager.playDiscoveryNote(7, 0.13, 0.11, 'triangle');
              view.title('The Silent Expanse');
            }
          }
        }
      }
      if (resonance > 0 && clock >= nextNote) {
        audioManager.playDiscoveryNote(theme[note++ % theme.length] + (secret ? 12 : 0), resonance);
        nextNote = clock + 1.6 - resonance * 0.85;
      }
      view.identify(label, labelX, labelY);
      view.say(clock < messageUntil ? message : caption, prompt);
      view.progress(t);
    };
    this.events.on(Phaser.Scenes.Events.UPDATE, step);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.events.off(Phaser.Scenes.Events.UPDATE, step);
      view.destroy();
      if (stopped) audioManager.setPaused('gameplay', false);
    });
  }
}
