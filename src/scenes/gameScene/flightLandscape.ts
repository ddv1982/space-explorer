import { combatWidth, movementBuffer } from '@/utils/flightFrame';
import { surveySignal } from '../shared/surveySignal';
import { surveyEcho } from '@/config/surveyEcho';
import type { Boss } from '@/entities/enemies/Boss';
import type { EnemyBase } from '@/entities/enemies/EnemyBase';
import { createRiseEntrance } from './spectacle/riseEntrance';
import { createGearEntrance } from './spectacle/gearEntrance';
import { createAssembleEntrance } from './spectacle/assembleEntrance';
import { createStalkEntrance } from './spectacle/stalkEntrance';
import { createChoirEntrance } from './spectacle/choirEntrance';
import { createArkEntrance } from './spectacle/arkEntrance';
import { createEclipseEntrance } from './spectacle/eclipseEntrance';
import { createDrillEntrance } from './spectacle/drillEntrance';
import { createTwinEntrance } from './spectacle/twinEntrance';
import { createLineEntrance } from './spectacle/lineEntrance';
import { createShellEntrance } from './spectacle/shellEntrance';
import { createLatheEntrance } from './spectacle/latheEntrance';
import Phaser from 'phaser';
import { ease } from '@/systems/flight/passage';
import { createSectorRoute, rotorAngle, terrainTime } from '@/systems/flight/sectorRoute';
import { updatePlayerState, type PlayerStateData } from '@/systems/PlayerState';
import type { EffectsManager } from '@/systems/EffectsManager';
import type { LevelManager } from '@/systems/LevelManager';
import type { ParallaxBackground } from '@/systems/ParallaxBackground';
import type { ScoreManager } from '@/systems/ScoreManager';
import type { Player } from '@/entities/Player';
import { audioManager } from '@/systems/AudioManager';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';
import { createSeededRandom } from '@/utils/seededRandom';
import { getBackgroundMotion } from '@/config/motionSettings';
import { mixColor } from '@/utils/colorUtils';
import { glint, expose } from '../shared/orbit';
import { createOrbitalPassage } from './orbitalPassage';
import { createLowPass } from './spectacle/lowPass';
import { DESCENT_SECONDS, setPieceAt } from '@/systems/flight/setPiece';
import { SINK_MS } from '@/systems/effects/hullFragments';
import { SCROLL_SPEED } from '@/config/constants';
import { prefersReducedMotion } from '@/utils/device';
import { flightInset } from '@/utils/flightFrame';
import { neonLabelStyle } from '@/ui/neonTheme';

type Arrival = ReturnType<typeof createRiseEntrance> & {
  /** For scenery that stays with the boss after it has arrived. */
  update?(delta: number): void;
};

/** How each boss leaves the scenery it was hiding in. */
const ARRIVALS: Partial<Record<number, (...args: Parameters<typeof createRiseEntrance>) => Arrival>> = {
  4: createGearEntrance,
  5: createStalkEntrance,
  6: createAssembleEntrance,
  7: createChoirEntrance,
  8: createArkEntrance,
  9: createLatheEntrance,
  10: createEclipseEntrance,
  11: createDrillEntrance,
  12: createTwinEntrance,
  13: createLineEntrance,
  14: createShellEntrance,
};

export function createFlightLandscape(
  scene: Phaser.Scene,
  level: LevelManager,
  parallax: ParallaxBackground,
  effects: EffectsManager,
  score: ScoreManager,
  player: Player,
  state: PlayerStateData,
  ships: () => readonly EnemyBase[]
) {
  const number = level.currentLevel;
  const config = level.getLevelConfig();
  const random = createSeededRandom(`orbit-${number}-${state.runSeed}`);
  const orbit = createOrbitalPassage(scene, number, parallax, state.runSeed);
  const echo = surveyEcho(number, state.runSeed, state.voyage?.mode === 'plus');
  const ground = createLowPass(scene, number, parallax.sky.mirrored);
  // Normal blending cuts the most glare over bright scenery and almost none
  // over space, without reading back the framebuffer. Stay below the survey lights (-2).
  const shades: Phaser.GameObjects.Image[] = [];
  function shadeFormation() {
    let count = 0;
    for (const ship of ships()) {
      if (!ship.visible || !ship.alpha) continue;
      const shade = (shades[count++] ??= scene.add
        .image(0, 0, PARTICLE_ATLAS, PARTICLE.glow)
        .setTint(0x02051a)
        .setDepth(-3));
      const span = Math.min(160, 36 + 2.9 * Math.max(ship.displayWidth, ship.displayHeight));
      expose(shade.setVisible(true), ship.x, ship.y, span, span, 0.88 * ship.alpha);
    }
    for (; count < shades.length; count++) shades[count].setVisible(false);
  }
  // Duels and boss waves stop route updates, but their hulls still move.
  scene.events.on(Phaser.Scenes.Events.POST_UPDATE, shadeFormation);
  const climax = config.sections?.find(({ phase }) => phase === 'climax');
  const reach = (progress: number) => (progress * config.levelDistance) / (SCROLL_SPEED * 60);
  const descent = reach(climax?.startProgress ?? 1);
  /** Without a boss to keep it down, the flight climbs back into orbit for its last leg. */
  const climb = config.boss ? Infinity : reach(climax?.endProgress ?? 1);
  const view = { width: 0, height: 0, left: 0 };
  let bossSeconds = 0,
    ended = 0,
    leaving = false,
    falling = false,
    thin = false;
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    scene.events.off(Phaser.Scenes.Events.POST_UPDATE, shadeFormation);
    audioManager.thinScore(false);
    if (!level.isComplete()) audioManager.stopFilm();
  });
  let escort: Arrival['update'];
  function lowPass(delta: number) {
    if (!ground) return;
    if (leaving) ended += delta / 1000;
    else ended = Math.max(0, level.travelSeconds - climb);
    if (level.hasBossSpawned()) bossSeconds += delta / 1000;
    const still = getBackgroundMotion() === 'still' || prefersReducedMotion();
    view.width = Number(scene.scale.width);
    view.height = Number(scene.scale.height);
    view.left = -flightInset(scene.scale);
    const pose = setPieceAt({ seconds: level.travelSeconds, start: descent, bossSeconds, ended }, still);
    ground.layout(pose, view, still ? 0 : delta);
    if (pose.cover > 0 !== falling) {
      falling = !falling;
      // Air tears past on the way down, and again on the way up.
      if (falling && !still)
        audioManager.playFilmCue({ at: 0, pass: [-0.3, 0.3], seconds: DESCENT_SECONDS + 1, size: 0.8 });
    }
    // Close to the ground the score loses its weight. The boss brings it back.
    const low = pose.ground && !level.hasBossSpawned();
    if (low !== thin) audioManager.thinScore((thin = low));
    ground.shadows.begin(ground.strike);
    if (ground.down) {
      ground.shadows.cast(player);
      for (const ship of ships()) if (ship.active) ship.castShadow(ground.shadows.cast);
    }
    ground.shadows.end();
    escort?.(delta);
  }
  const localLight = { x: 0, y: 0, visible: false };
  const route = createSectorRoute(number, state.surveys ?? 0, random);
  const landmarks = route.landmarks.map((point, index) => {
    const frame = (index + number - 1) % 3;
    const body = scene.add
      .image(0, 0, 'orbital', String(frame))
      .setDepth(-12)
      .setLighting(false)
      .setAlpha(0.82)
      .setTint(mixColor(0x92a6c1, orbit.sun.colour, 0.25));
    const lamp = glint(scene, -6.5, echo && index === 1 ? 0xffcc79 : config.planetPalette[1], PARTICLE.flare);
    return { point, body, lamp };
  });
  // Local engine wash only when reaching the flight limit. No rails across the panorama.
  const wash = glint(scene, -6.5, 0x64dfff).setDisplaySize(78, 180).setVisible(false);
  const signal = surveySignal(scene, -2);
  const hint = scene.add
    .text(0, 0, 'FLY CLOSE TO SCAN', neonLabelStyle(13, '#afffe9', 0.5))
    .setOrigin(0.5)
    .setDepth(-1)
    .setStroke('#020718', 4)
    .setVisible(false);
  const log = scene.add
    .text(0, 0, '', neonLabelStyle(15, '#dbfff9', 0.5))
    .setOrigin(0.5)
    .setStroke('#020718', 5)
    .setDepth(-1)
    .setVisible(false);
  let swell = 0,
    lastPulse = 0,
    resonant = false;
  function weather(delta: number, signal = 0) {
    lowPass(delta);
    const width = combatWidth(scene.scale);
    const pressure = player.isAlive ? player.edgePressure : 0;
    wash.setVisible(pressure !== 0);
    if (pressure) {
      const buffer = movementBuffer(scene.scale, width);
      wash.setPosition(pressure < 0 ? -buffer : width + buffer, player.y).setAlpha(0.65 * Math.abs(pressure));
    }
    // A duel can interrupt a rise. Let it ebb and return on the game clock.
    swell += (signal - swell) * (1 - Math.exp(-delta / 300));
    const pulse = orbit.updateWeather(delta, swell);
    if (pulse > 0.45 && lastPulse <= 0.45 && !level.hasBossSpawned()) {
      audioManager.playDiscoveryNote(-12, 0.18);
      audioManager.playDiscoveryNote(-5, 0.1, 0.24, 'triangle');
    }
    const close = orbit.pose().diameter > Math.min(width, scene.scale.height) * 1.8;
    if (close && !resonant) audioManager.playDiscoveryNote(-29, 0.34);
    resonant = close;
    lastPulse = pulse;
  }
  let noticeUntil = 0,
    spin = 0;
  // During the fight the route clock no longer drives scenery. Leave the planet on the horizon.
  const approach = config.boss ? config.bossTriggerProgress : 1;
  const layout = (delta = 0) => {
    const width = combatWidth(scene.scale),
      height = Number(scene.scale.height);
    const seconds = level.travelSeconds;
    const progress = Math.min(1, level.progress / approach);
    const size = route.layout(width, height, seconds, level.hasBossSpawned());
    // Drift fades all the way out before realigning with the next
    // site. Use route time, so arena and duel clocks cannot translate it.
    const [first, second, third] = route.landmarks;
    const pass = seconds < second.site.start - 4 ? first : seconds < third.site.start - 4 ? second : third;
    const age = seconds - pass.site.start;
    const rescue = ease((seconds - third.site.start + 4) / 4);
    if (config.terrain === 'wreck' && orbit.cue) orbit.cue[3] = rescue;
    const drift = ease((pass === first ? seconds : age + 4) / 3) * ease((17 - age) / 2);
    orbit.layout(progress, parallax.lightLevel, pass.bearing, drift * (1 - 0.87 * rescue));
    let target = 0;
    localLight.visible = false;
    signal.hide();
    hint.setVisible(false);
    for (const { body, lamp, point } of landmarks) {
      // A slow swell in the planet's own weather anticipates each passing
      // feature. Duels and bosses update weather without advancing the route.
      const lead = terrainTime(point.site.start, config.terrain === 'shadow') - seconds;
      // On migration passes the visitor replaces the usual terrain.
      if (lead > -1 && lead < 5 && !(config.migration && point === second)) {
        target = 1 - ((lead - 2) / 3) ** 2;
        // Keep the live rotor angle and clamp altitude through contact.
        if (orbit.cue && !(orbit.cue[3] && (config.terrain === 'rotor' || config.terrain === 'calf'))) {
          orbit.cue[1] = config.terrain === 'rotor' ? rotorAngle(-lead) : lead;
          orbit.cue[2] = Math.sign(point.bearing);
        }
      }
      const { x: px, y: py, angle, visible } = point;
      body.setVisible(visible);
      lamp.setVisible(visible);
      if (!visible) continue;
      body
        .setPosition(px, py)
        .setScale(size / 134)
        .setRotation(angle + spin);
      expose(lamp, px, py, size * 0.46, size * 0.18, 0.38);
      const age = seconds - point.site.start;
      if (!point.surveyed && age >= 0 && py < height) {
        const y = py - size * 0.32;
        signal.show(px, y, age, getBackgroundMotion() === 'glide');
        if (number === 1 && point === route.landmarks[0] && age < 3)
          hint.setPosition(Math.max(75, Math.min(width - 75, px)), y - 18).setVisible(true);
      }
      localLight.visible = true;
      localLight.x = px;
      localLight.y = py;
    }
    weather(delta, config.terrain === 'lens' || level.hasBossSpawned() ? 0 : target);
    log.setPosition(width / 2, height - 40);
    if (log.visible) log.setScale(Math.min(1, (width - 24) / log.width));
  };
  layout();
  parallax.optics = { lens: orbit.singularity, wave: effects.shockwave };
  effects.onLight = ground?.flash;
  effects.onCrash = (x, y, size) => ground?.crash(x, y, size);
  effects.followSun(orbit.sun);
  effects.followStation(localLight);
  const arrive = (boss: Boss) => {
    log.setVisible(false);
    signal.hide();
    hint.setVisible(false);
    localLight.visible = false;
    for (const { body, lamp } of landmarks) {
      body.setVisible(false);
      lamp.setVisible(false);
    }
    if (!ground) return;
    const create = ARRIVALS[number] ?? createRiseEntrance;
    for (const ship of [boss, boss.twin]) {
      if (!ship) continue;
      const arrival: Arrival = create(scene, ship, ground, effects);
      ship.enter(arrival);
      escort = arrival.update ?? escort;
    }
  };

  function update(delta: number) {
    const seconds = level.travelSeconds;
    if (getBackgroundMotion() === 'glide') spin += delta * 0.000043;
    layout(delta);
    const discovery = route.discover(player);
    if (discovery) {
      const { surveys, points, point } = discovery;
      updatePlayerState(scene.registry, { surveys });
      const rare = echo && point === route.landmarks[1];
      score.addScore(points + (rare ? 500 : 0));
      audioManager.playSfx('powerUpPickup');
      effects.pulseLight(point.x, point.y, config.planetPalette[1], 230, 1.4, 650);
      log
        .setText(rare ? echo + '  +750' : point.site.discovery + '  +' + points)
        .setVisible(true)
        .setScale(Math.min(1, (combatWidth(scene.scale) - 24) / log.width));
      noticeUntil = seconds + 3.4;
    }
    log.setAlpha(Phaser.Math.Clamp((noticeUntil - seconds) * 2, 0, 1));
    if (seconds >= noticeUntil) log.setVisible(false);
    return route.flybyAt(seconds);
  }

  /** After the last wreck lands, climb out through the ash. Returns how long the scene should stay. */
  function depart() {
    if (!ground?.down) return { hold: 740, fade: 480, colour: 0x00000c };
    const fought = level.hasBossSpawned();
    const sink = fought && effects.dropsWreckage ? SINK_MS : 0;
    const settle = fought ? 650 : 0;
    scene.time.delayedCall(sink + settle, () => (leaving = true));
    return { hold: sink + settle + (DESCENT_SECONDS / 2) * 1000 - 260, fade: 260, colour: ground.veil };
  }

  return {
    ground,
    depart,
    /** The controls are gone, the scenery is not. */
    drift: lowPass,
    weather,
    reflectSite: orbit.reflectSite,
    siteLight: orbit.siteLight,
    forecast: orbit.forecast,
    landmarks: route.landmarks,
    sun: orbit.sun,
    layout,
    update,
    arrive,
  };
}
