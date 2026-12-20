import type { SkyHandoff } from '@/systems/flight/farSky';
import { endRun } from './shared/endRun';
import { flags } from '@/config/discoveries';
import { returnFleet } from './passage/returnFleet';
import { passageContacts } from './passage/contacts';
import Phaser from 'phaser';
import { CROSSINGS } from '@/config/crossings';
import { crossingDestination, finishCrossing } from '@/systems/expedition/progression';
import { getLevelConfig } from '@/config/LevelsConfig';
import { audioManager } from '@/systems/AudioManager';
import { getPlayerState, updatePlayerState } from '@/systems/PlayerState';
import { ease, FLIGHT_SECONDS, ANOMALY_SECONDS } from '@/systems/flight/passage';
import { story as narrative } from '@/config/story/catalog';
import { queuePlanetPortrait } from './planetIntermission/planetPortraits';
import { crossingLayers, queueOrbitLayer } from './shared/orbitLayers';
import { ensureSceneRegistered, advanceScene } from './sceneRegistry';
import { collapsingSails } from './passage/escape';
import { createPilot } from './passage/pilot';
import { crossingView } from './passage/view';
import { filmImage } from '@/systems/flight/filmSprites';
import { createVista, approachShip, queueFilm } from './passage/vista';

import { radioSetting } from '@/config/story/chapters';
import { chapterFilm } from './cinematics/chapters';

const theme = [-5, 2, 4, -1, 0];
const DOCK_SECONDS = 2.8;

/** A safe, steerable leg with its own clock. Nothing here enters the combat pools. */
export class PassageScene extends Phaser.Scene {
  constructor() {
    super('Passage');
  }
  preload() {
    const state = getPlayerState(this.registry);
    const { level } = state;
    queueFilm(this, state.hull);
    for (const layer of crossingLayers(level)) queueOrbitLayer(this, layer);
    queuePlanetPortrait(this, level);
    queuePlanetPortrait(this, crossingDestination(state).planet);
  }

  create({ elapsed: weatherTime, sky: handoff }: { elapsed?: number; sky?: SkyHandoff } = {}) {
    const state = getPlayerState(this.registry);
    const { level, runSeed } = state;
    const { crossing } = narrative;
    const route = CROSSINGS[level - 1];
    // Warm the next sky during free flight. Game still requests it on a cache miss.
    const destination = crossingDestination(state);
    audioManager.flight.prepare('dock');
    const dailyEnd = destination.scene === 'Victory';
    const home = destination.scene === 'Epilogue';
    const next = destination.scene === 'Game';
    const nextSceneKey = home && radioSetting.get() === 'off' ? 'Victory' : destination.scene;
    void ensureSceneRegistered(this, nextSceneKey).catch(() => {});
    const sky = 'nebula-' + destination.planet;
    if (!dailyEnd && !home && !this.textures.exists(sky)) {
      this.load.image(sky, '/assets/planets/' + sky + '.webp');
      this.load.start();
    }
    const vista = createVista(this, level, route, runSeed, destination.planet, home, weatherTime, handoff);
    const fleet = home ? returnFleet(this, state, vista.motion) : undefined;
    if ((state.fieldwork?.claims[level - 1] ?? 0) & flags.station) vista.relight();
    const pilot = createPilot(this);
    const ship = approachShip(this, state.hull);
    const station = filmImage(this, 4, -2);
    station.setVisible(false);
    const contacts = passageContacts(this, state, route, destination.scene, vista.motion);
    const escape = home ? collapsingSails(this, vista.motion) : null;
    let escaping = !!escape;
    let fleetClock = 0;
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
    audioManager.startMusic(escaping ? getLevelConfig(1).music.stage : 'ambient');
    const finish = () => {
      if (stopped || done) return;
      done = true;
      const target = finishCrossing(this.registry, state);
      if (target === 'Victory' || target === 'Epilogue')
        void endRun(this, radioSetting.get() === 'off' ? 'Victory' : target);
      else void advanceScene(this, target);
    };
    const homeAction = 'Finish crossing';
    const enterOrbit = () => {
      this.input.keyboard?.resetKeys();
      escaping = false;
      elapsed = 0;
      escape?.(12, 0, 0);
      view.title(route.name);
      view.action(homeAction);
      audioManager.startMusic('ambient');
    };
    const repeat = () => {
      elapsed = 0;
      fleetClock = 0;
      contacts.reset();
      message = home ? crossing.repeatHome : crossing.repeat;
      messageUntil = clock + 3;
    };
    let film = chapterFilm(this, state, vista, ship, (line) => view.speak(line));
    let visiting = false;
    const dock = () => {
      if (done || stopped || visiting) return;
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
      view.title(home ? 'The last crossing' : 'Docking approach');
      view.action('Skip');
      audioManager.flight.play('dock');
    };
    const view = crossingView(
      film?.title ?? (escaping ? 'Escape the cradle' : route.name),
      film
        ? 'Skip scene'
        : escaping
          ? 'Skip escape'
          : home
            ? homeAction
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
      repeat
    );
    const story = !dailyEnd && !next;
    const canLand = () => story && !escaping && !film && !secret && !docking && !done && !stopped && !visiting;
    const explore = (initial = 0) => {
      if (!canLand()) return;
      visiting = true;
      this.input.keyboard?.resetKeys();
      audioManager.speech.stop();
      view.suspend(true);
      void ensureSceneRegistered(this, 'Surface')
        .then(() => {
          if (!this.scene.isActive()) return;
          updatePlayerState(this.registry, { score: state.score, passages: state.passages });
          this.events.once(Phaser.Scenes.Events.WAKE, () => {
            visiting = false;
            view.suspend(false);
            this.input.keyboard?.resetKeys();
            const current = getPlayerState(this.registry);
            state.score = current.score;
            const newlyLit =
              !((state.fieldwork?.claims[level - 1] ?? 0) & flags.station) &&
              (current.fieldwork?.claims[level - 1] ?? 0) & flags.station;
            state.fieldwork = current.fieldwork;
            if (newlyLit) {
              vista.relight();
              message = crossing.lamp + name + '.';
              messageUntil = clock + 4;
              audioManager.playDiscoveryNote(7, 0.45);
            }
            audioManager.startMusic('ambient');
            if (elapsed > 34) elapsed = 34;
          });
          this.scene.launch('Surface', { orbit: true, elapsed: vista.forecast?.elapsed, initial });
          this.scene.sleep();
        })
        .catch(() => {
          visiting = false;
          view.suspend(false);
          message = crossing.error;
          messageUntil = clock + 4;
        });
    };
    let hovering: number | undefined,
      hoverSince = 0;
    this.input.keyboard?.on('keydown-E', (event: KeyboardEvent) => {
      if (!event.repeat) explore(hovering);
    });
    const { planetName: name, terrain } = getLevelConfig(level);
    const landingPrompt = name + crossing.explore;
    this.input.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      const site = vista.region(pointer.x, pointer.y);
      if (pointer.getDistance() < 9 && site !== undefined) explore(site);
    });
    const underWay = crossing.steer;
    const landing = level === 10 ? crossing.kestrel : crossing.clear;
    function discover(text: string, fold: boolean) {
      message = text;
      messageUntil = clock + 4.8;
      if (!fold) return;
      secret = ANOMALY_SECONDS;
      audioManager.playDiscoveryNote(-24, 0.5);
      audioManager.playDiscoveryNote(7.13, 0.14, 0.08, 'triangle');
      audioManager.playDiscoveryNote(7, 0.13, 0.11, 'triangle');
      view.title('The Silent Expanse');
    }
    // The railway answers twice after the flight log. Drive this from
    // crossing time so docking, pausing and skipping leave no queued tone.
    let answer = 0;
    const step = (_time: number, delta: number) => {
      if (stopped || done || visiting) return;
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
        contacts.hide();
        vista.draw(dt, elapsed / FLIGHT_SECONDS, false, false, state.passages);
        const diameter = Math.min(1216, unit * (0.36 + t * 1.76));
        station
          .setPosition(w * 0.5, h * 0.43)
          .setDisplaySize(diameter, diameter * 0.8)
          .setVisible(true)
          .setAlpha(ease(t * 6));
        ship.place(
          Phaser.Math.Linear(pilot.x * w, w * 0.5, t),
          h * Phaser.Math.Linear(pilot.y, 0.43, t),
          sail * (1 - 0.82 * t),
          0,
          0.56,
          1 - ease((t - 0.86) / 0.14)
        );
        view.say(
          home ? crossing.escape : dailyEnd ? 'Daily route complete.' : next ? crossing.resupply : crossing.dock,
          name
        );
        view.progress(t);
        return;
      }
      pilot.move(dt);
      const px = pilot.x * w;
      if (escaping && escape) {
        elapsed += dt / 1000;
        if (elapsed >= 12) return enterOrbit();
        vista.draw(dt, 0, false, false, state.passages);
        ship.place(px, pilot.y * h, sail, vista.motion ? pilot.roll : 0, 0.8);
        if (escape(elapsed, px, pilot.y * h)) {
          state.score += 250;
          message = 'Clear passage   +250';
          messageUntil = clock + 1;
        }
        view.say(clock < messageUntil ? message : crossing.sail, crossing.bonus);
        view.progress(elapsed / 12);
        return;
      }
      if (secret > 0) {
        secret = Math.max(0, secret - dt / 1000);
        if (!secret) {
          view.title(route.name);
          message = crossing.resume;
          messageUntil = clock + 3;
        }
      } else if (!fleet || fleetClock >= 6.5) elapsed += dt / 1000;
      if (elapsed >= FLIGHT_SECONDS) {
        dock();
        return;
      }
      if (terrain === 'wreck' && answer < 2 && elapsed >= 0.45 + answer * 1.28) {
        if (!audioManager.speech.speaking) audioManager.playDiscoveryNote(answer ? -2 : -9, answer ? 0.23 : 0.35);
        answer++;
      }
      const t = elapsed / FLIGHT_SECONDS;
      const py = pilot.y * h;
      fleetClock += dt / 1000;
      const rollCall = fleet?.(fleetClock);
      vista.draw(dt, secret ? 1 - secret / ANOMALY_SECONDS : t, secret > 0, false, state.passages);
      ship.place(px, py, sail * (0.7 + pilot.y * 0.47), vista.motion ? pilot.roll : 0, 0.32 + (1 - pilot.y) * 0.25);
      station
        .setVisible(!secret && elapsed > 34)
        .setPosition(w * 0.5, h * 0.43)
        .setAlpha(ease((elapsed - 34) / 4))
        .setDisplaySize(unit * 0.36, unit * 0.288);
      contacts.hide();
      view.extend(elapsed > 34);
      let caption = home ? crossing.convoy : landing;
      let prompt = home ? crossing.fleet : underWay;
      let resonance = 0;

      if (secret > 0) {
        caption = crossing.fold;
        prompt = crossing.countdown + Math.ceil(secret) + ' s';
        resonance = 0.7;
      } else if (elapsed > 34) {
        caption = home ? crossing.last : next || dailyEnd ? 'The crossing is clear.' : crossing.hangar;
        prompt = (home ? homeAction + ' in ' : 'Dock in ') + Math.ceil(FLIGHT_SECONDS - elapsed) + ' s';
      } else {
        const active = contacts.update(elapsed, dt, px, py, view, discover);
        if (active) ({ caption, prompt, resonance } = active);
      }
      if (resonance > 0 && clock >= nextNote) {
        audioManager.playDiscoveryNote(theme[note++ % theme.length] + (secret ? 12 : 0), resonance);
        nextNote = clock + 1.6 - resonance * 0.85;
      }
      if (story) {
        const pointer = this.input.activePointer;
        const site =
          canLand() && !pointer.isDown && !pointer.wasTouch && this.input.isOver
            ? vista.region(pointer.x, pointer.y)
            : undefined;
        if (site !== hovering) {
          hovering = site;
          hoverSince = clock;
        }
        if (site !== undefined && clock - hoverSince > 0.36 && elapsed <= 34 && !resonance) prompt = landingPrompt;
      }
      if (secret || elapsed > 34) view.identify('');
      if (fleet && fleetClock < 6.5) prompt = crossing.company;
      view.say(rollCall || (clock < messageUntil || audioManager.speech.speaking ? message : caption), prompt);
      view.progress(t);
    };
    this.events.on(Phaser.Scenes.Events.UPDATE, step);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      audioManager.flight.stop();
      this.events.off(Phaser.Scenes.Events.UPDATE, step);
      view.destroy();
      if (stopped) audioManager.setPaused('gameplay', false);
    });
  }
}
