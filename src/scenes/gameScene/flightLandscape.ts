import { GAME_SCENE_EVENTS } from '@/systems/GameSceneEvents';
import Phaser from 'phaser';
import { EXPEDITION, FLYBY_SECONDS, surveyBit } from '@/config/expedition';
import { getPlayerState, setPlayerState } from '@/systems/PlayerState';
import type { EffectsManager } from '@/systems/EffectsManager';
import type { LevelManager } from '@/systems/LevelManager';
import type { ParallaxBackground } from '@/systems/ParallaxBackground';
import type { ScoreManager } from '@/systems/ScoreManager';
import type { Player } from '@/entities/Player';
import { audioManager } from '@/systems/AudioManager';
import { PARTICLE } from '@/systems/effects/particleTextureFactory';
import { createSeededRandom } from '@/utils/seededRandom';
import { prefersReducedMotion } from '@/utils/device';
import { createOrbit } from '../shared/orbit';
import { neonLabelStyle } from '../shared/neonUiTheme';

// The playfield travels with the formation. The chart underneath it can be crossed in
// either direction without changing deadlines or dragging a bullet out of its lane.
function wrap(value: number, span: number) {
  return value - Math.floor(value / span + 0.5) * span;
}
export function createFlightLandscape(
  scene: Phaser.Scene,
  level: LevelManager,
  parallax: ParallaxBackground,
  effects: EffectsManager,
  score: ScoreManager,
  player: Player
) {
  const number = level.currentLevel;
  const config = level.getLevelConfig();
  const sites = EXPEDITION[number - 1].sites;
  const state = getPlayerState(scene.registry);
  let found = state.surveys ?? 0;
  const random = createSeededRandom(`orbit-${number}-${state.runSeed}`);
  const reduced = prefersReducedMotion();
  const orbit = createOrbit(scene, number);
  const sun = orbit(0);
  effects.followSun(sun, config.planetPalette[1]);
  const localLight = { x: 0, y: 0, visible: false };
  effects.followStation(localLight);
  const landmarks = sites.map((site, index) => {
    const frame = (index + number - 1) % 3;
    const body = scene.add.image(0, 0, 'orbital', String(frame)).setDepth(-12).setTint(0x7584a1);
    const lamp = scene.add
      .image(0, 0, PARTICLE.flare)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(-11)
      .setTint(config.planetPalette[1]);
    return {
      site,
      index,
      body,
      lamp,
      bearing: (random() * 0.16 + 0.17) * ((number + index) % 2 ? -1 : 1),
      angle: random() * Math.PI,
    };
  });
  const belt = Array.from({ length: 58 }, (_, i) => {
    const rock = scene.add
      .image(0, 0, 'asteroid-texture', String(i % 4))
      .setDepth(-14)
      .setTint(0x485878)
      .setRotation(random() * 6.28);
    const scale = 0.16 + random() ** 3 * 1.1;
    rock.setScale(scale);
    const u = random() - 0.5;
    return { rock, u, v: Math.sin(u * 6.28 + number) * 0.22 + random() * 0.2 - 0.1, depth: 0.29 + scale * 0.26 };
  });
  const log = scene.add
    .text(0, 0, '', neonLabelStyle(15, '#dbfff9', 0.5))
    .setOrigin(0.5)
    .setStroke('#020718', 5)
    .setDepth(-1)
    .setVisible(false);
  let x = 0,
    y = 0,
    driftX = 0,
    driftY = 0,
    noticeUntil = 0;
  // During the fight the route clock no longer drives scenery. Leave the planet on the horizon.
  const approach = config.hasBoss ? config.bossTriggerProgress : 1;
  const layout = () => {
    const width = Number(scene.scale.width),
      height = Number(scene.scale.height);
    const span = Math.min(width, height);
    const seconds = level.travelSeconds;
    const progress = Math.min(1, level.progress / approach);
    const flightX = Math.max(1.7 * width, 1120);
    const flightY = Math.max(1350, height * 1.9);
    Object.assign(
      sun,
      orbit(
        progress,
        reduced ? 0 : Math.tanh(x / 1600) * width * 0.18,
        reduced ? 0 : Math.tanh(y / 1200) * height * 0.14
      )
    );
    localLight.visible = false;
    for (const item of belt) {
      const px = width / 2 + wrap(item.u * flightX - x * item.depth, flightX);
      const py = height / 2 + wrap(item.v * flightY + (seconds * 82 - y) * item.depth, flightY);
      item.rock.setVisible(!reduced && px > -50 && px < width + 50 && py > -50 && py < height + 50).setPosition(px, py);
    }
    for (const { body, lamp, bearing, angle, site } of landmarks) {
      const px = width / 2 + wrap(bearing * width - x, flightX);
      const py = height * 0.38 + (seconds - site.start) * 69 - y;
      const size = Math.min(176, span * 0.29);
      const visible = !level.hasBossSpawned() && px > -size && px < width + size && py > -size && py < height + size;
      body.setVisible(visible);
      lamp.setVisible(visible);
      if (!visible) continue;
      body
        .setPosition(px, py)
        .setScale(size / 92)
        .setRotation(angle + (reduced ? 0 : seconds * 0.043));
      lamp
        .setPosition(px, py)
        .setDisplaySize(size * 0.66, size * 0.28)
        .setAlpha(0.55);
      localLight.visible = true;
      localLight.x = px;
      localLight.y = py;
    }
    log.setPosition(width / 2, height - 40);
    if (log.visible) log.setScale(Math.min(1, (width - 24) / log.width));
  };
  layout();
  if (config.hasBoss)
    scene.events.once(GAME_SCENE_EVENTS.bossSpawn, () => {
      log.setVisible(false);
      localLight.visible = false;
      for (const { body, lamp } of landmarks) {
        body.setVisible(false);
        lamp.setVisible(false);
      }
    });
  scene.scale.on(Phaser.Scale.Events.RESIZE, layout);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.scale.off(Phaser.Scale.Events.RESIZE, layout));
  return (delta: number) => {
    const seconds = level.travelSeconds;
    const dt = Math.min(delta, 100) / 1000;
    const ease = 1 - Math.exp(-dt * 5.5);
    driftX += (player.courseX * 265 - driftX) * ease;
    driftY += (player.courseY * 172 - driftY) * ease;
    x += driftX * dt;
    y += driftY * dt;
    parallax.travel(driftX * dt, driftY * dt);
    layout();
    for (const { site, index, body } of landmarks) {
      const bit = surveyBit(number, index);
      if (!body.visible || !player.isAlive || found & bit) continue;
      if (Math.hypot(body.x - player.x, body.y - player.y) > body.displayWidth * 0.55) continue;
      found |= bit;
      setPlayerState(scene.registry, { ...getPlayerState(scene.registry), surveys: found });
      score.addScore(250);
      audioManager.playSfx('powerUpPickup');
      effects.pulseLight(body.x, body.y, config.planetPalette[1], 230, 1.4, 650);
      log
        .setText(site.discovery)
        .setVisible(true)
        .setScale(Math.min(1, (Number(scene.scale.width) - 24) / log.width));
      noticeUntil = seconds + 3.4;
    }
    log.setAlpha(Phaser.Math.Clamp((noticeUntil - seconds) * 2, 0, 1));
    if (seconds >= noticeUntil) log.setVisible(false);
    return sites.find((s) => seconds >= s.start && seconds < s.start + FLYBY_SECONDS);
  };
}
