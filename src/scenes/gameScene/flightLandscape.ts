import { GAME_SCENE_EVENTS } from '@/systems/GameSceneEvents';
import Phaser from 'phaser';
import { createSectorRoute, wrap } from '@/systems/flight/sectorRoute';
import { updatePlayerState, type PlayerStateData } from '@/systems/PlayerState';
import type { EffectsManager } from '@/systems/EffectsManager';
import type { LevelManager } from '@/systems/LevelManager';
import type { ParallaxBackground } from '@/systems/ParallaxBackground';
import type { ScoreManager } from '@/systems/ScoreManager';
import type { Player } from '@/entities/Player';
import { audioManager } from '@/systems/AudioManager';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';
import { createSeededRandom } from '@/utils/seededRandom';
import { prefersReducedMotion } from '@/utils/device';
import { createOrbit } from '../shared/orbit';
import { neonLabelStyle } from '../shared/neonUiTheme';

export function createFlightLandscape(
  scene: Phaser.Scene,
  level: LevelManager,
  parallax: ParallaxBackground,
  effects: EffectsManager,
  score: ScoreManager,
  player: Player,
  state: PlayerStateData
) {
  const number = level.currentLevel;
  const config = level.getLevelConfig();
  const random = createSeededRandom(`orbit-${number}-${state.runSeed}`);
  const reduced = prefersReducedMotion();
  const orbit = createOrbit(scene, number);
  const localLight = { x: 0, y: 0, visible: false };
  const route = createSectorRoute(number, state.surveys ?? 0, random);
  const landmarks = route.landmarks.map((point, index) => {
    const frame = (index + number - 1) % 3;
    const body = scene.add.image(0, 0, 'orbital', String(frame)).setDepth(-12).setTint(0x7584a1);
    const lamp = scene.add
      .image(0, 0, PARTICLE_ATLAS, PARTICLE.flare)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(-11)
      .setTint(config.planetPalette[1]);
    return { point, body, lamp };
  });
  const belt = Array.from({ length: 58 }, (_, i) => {
    const rock = scene.add
      .image(0, 0, 'asteroid-texture', String(i % 4))
      .setDepth(-14)
      .setTint(0x485878)
      .setRotation(random() * 6.28);
    // Distant decorative belt silhouettes skip dynamic normal-map shading to avoid extra lit-pipeline work.
    rock.setLighting(false);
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
  let noticeUntil = 0;
  // During the fight the route clock no longer drives scenery. Leave the planet on the horizon.
  const approach = config.hasBoss ? config.bossTriggerProgress : 1;
  const layout = () => {
    const width = Number(scene.scale.width),
      height = Number(scene.scale.height);
    const seconds = level.travelSeconds;
    const progress = Math.min(1, level.progress / approach);
    route.layout(width, height, seconds, level.hasBossSpawned());
    const { x, y, width: flightX, height: flightY, size } = route.chart;
    orbit.update(
      progress,
      reduced ? 0 : Math.tanh(x / 1600) * width * 0.18,
      reduced ? 0 : Math.tanh(y / 1200) * height * 0.14
    );
    localLight.visible = false;
    for (const item of belt) {
      const px = width / 2 + wrap(item.u * flightX - x * item.depth, flightX);
      const py = height / 2 + wrap(item.v * flightY + (seconds * 82 - y) * item.depth, flightY);
      item.rock.setVisible(!reduced && px > -50 && px < width + 50 && py > -50 && py < height + 50).setPosition(px, py);
    }
    for (const { body, lamp, point } of landmarks) {
      const { x: px, y: py, angle, visible } = point;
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
  effects.followSun(orbit.sun, orbit.sun.colour);
  effects.followStation(localLight);
  const hideLandmarks = () => {
    log.setVisible(false);
    localLight.visible = false;
    for (const { body, lamp } of landmarks) {
      body.setVisible(false);
      lamp.setVisible(false);
    }
  };
  if (config.hasBoss) scene.events.once(GAME_SCENE_EVENTS.bossSpawn, hideLandmarks);

  function update(delta: number) {
    const seconds = level.travelSeconds;
    route.advance(delta, player.courseX, player.courseY);
    parallax.travel(route.chart.dx, route.chart.dy);
    layout();
    const discovery = route.discover(player);
    if (discovery) {
      const { surveys, points, point } = discovery;
      updatePlayerState(scene.registry, { surveys });
      score.addScore(points);
      audioManager.playSfx('powerUpPickup');
      effects.pulseLight(point.x, point.y, config.planetPalette[1], 230, 1.4, 650);
      log
        .setText(point.site.discovery)
        .setVisible(true)
        .setScale(Math.min(1, (Number(scene.scale.width) - 24) / log.width));
      noticeUntil = seconds + 3.4;
    }
    log.setAlpha(Phaser.Math.Clamp((noticeUntil - seconds) * 2, 0, 1));
    if (seconds >= noticeUntil) log.setVisible(false);
    return route.flybyAt(seconds);
  }

  return { layout, update, destroy: () => scene.events.off(GAME_SCENE_EVENTS.bossSpawn, hideLandmarks) };
}
