import { story } from '@/config/story/catalog';
import { chapterLines } from '@/systems/narrative/dialogue';
import { storyFlight } from '@/systems/expedition/modes';
import type Phaser from 'phaser';
import { radioSetting, type Line } from '@/config/story/chapters';
import type { PlayerStateData } from '@/systems/PlayerState';
import { ease } from '@/systems/flight/passage';
import { filmImage } from '@/systems/flight/filmSprites';
import { approachShip, type createVista } from '../passage/vista';
import { dialogue, signature } from './radio';

/** A replay of the same voyage goes straight to the crossing. */
let lastSeed: number | undefined;
const seen = new Set<number>();

export function chapterFilm(
  scene: Phaser.Scene,
  state: PlayerStateData,
  vista: ReturnType<typeof createVista>,
  ship: ReturnType<typeof approachShip>,
  say: (line: Line) => void
) {
  const { level, runSeed, voyage } = state;
  const { film } = story.chapters[level - 1];
  if (!film || radioSetting.get() === 'off' || !storyFlight(voyage)) return;
  if (lastSeed !== runSeed) {
    seen.clear();
    lastSeed = runSeed;
  }
  if (seen.has(level)) return;
  const { title, feature, seconds } = film;
  const lines = chapterLines(film.lines, state);
  const script = dialogue(lines, seconds, (line) => {
    say(line);
    if (line === 'mineToo' && radioSetting.get() === 'full') signature('echo', 0.19);
  });
  const loss = lines.indexOf('film7_5');
  const forecast = loss >= 0 ? approachShip(scene, state.hull) : undefined;
  forecast?.image.setTint(0x82e9ff);
  const vessel = (i: number) => {
    switch (feature) {
      case 'contact':
        return filmImage(scene, 1, -1).setFlipY(true).setTint(0xffb76b);
      case 'drifter':
        return scene.add.image(0, 0, 'orbital', '2').setDepth(-2);
      case 'rescue':
        return scene.add.image(0, 0, 'transit', '0').setDepth(-2);
      case 'cradle':
        return filmImage(scene, 3, -1);
      case 'city':
        return scene.add.image(0, 0, 'frontier', i % 2 ? '0' : '2').setDepth(-1);
      case 'veil':
        return filmImage(scene, 4, -3).setTint(0xbc9fff);
    }
  };
  const count = { contact: 1, drifter: 1, rescue: 2, cradle: 5, city: 14, veil: 3 }[feature];
  const cast = Array.from({ length: count }, (_, i) => vessel(i).setVisible(false));
  function draw(dt: number) {
    const beat = script.update(dt / 1000);
    const t = script.progress;
    const p = vista.motion ? ease(t) : 0.48;
    const { width: w, height: h } = scene.scale,
      u = Math.min(w, h);
    // Cut on complete phrases. A wide shot establishes the horizon, then
    // we move alongside the contact before returning to the pilot.
    const enter = Math.round(lines.length * 0.32),
      leave = lines.length - 1;
    const close = vista.motion && beat >= enter && beat < leave;
    const fade = ease(t * 12) * ease((1 - t) * 12);
    const cut = vista.motion ? ease(Math.min(Math.abs(beat - enter), Math.abs(beat - leave)) * 5) : 1;
    scene.cameras.main.setAlpha(0.12 + 0.88 * cut);
    vista.draw(dt, p, false, !close);

    // The future arrives in the same hull the pilot brought here.
    const blackout = forecast ? ease((beat - loss) * 0.72) * ease((loss + 2.1 - beat) * 4) : 0;
    forecast?.place(w * 0.5, h * 0.56, u * (vista.motion ? 0.37 - blackout * 0.16 : 0.29), 0, 0.32, 0.78 * blackout);
    for (const [i, image] of cast.entries()) {
      const z = (i + 0.5) / count;
      const side = i % 2 ? 1 : -1;
      let x = 0,
        y = 0,
        size = 0,
        roll = 0,
        alpha = fade;
      switch (feature) {
        case 'drifter':
          x = -0.22 + 0.16 * p;
          y = -0.06;
          size = 0.64 - 0.26 * p;
          roll = -0.34 + 0.63 * p;
          break;
        case 'contact':
          x = -0.25 + 0.43 * p;
          y = -0.22 + 0.21 * p;
          size = 0.16 + 0.44 * p;
          roll = 0.55 - 0.9 * p;
          break;
        case 'rescue':
          x = -0.05 + side * (0.29 - 0.22 * p);
          y = -0.12 + 0.05 * i;
          size = 0.19 + 0.42 * p;
          if (i === 1) alpha *= 0.54 * (1 - ease(t * 1.7));
          break;
        case 'city':
          x = (z - 0.5) * 0.81;
          y = Math.sin(z * 7 + p) * 0.135 - 0.05;
          size = 0.08 + 0.039 * Math.cos(i * 13);
          alpha *= ease((t - z * 0.52) * 8) * (1 - 0.97 * ease((blackout - z * 0.42) * 2));
          break;
        case 'veil':
          x = -0.09 + 0.085 * i;
          y = -0.04;
          size = 0.31 + 0.4 * i + 0.67 * p;
          roll = i * 0.88 + p * 0.5;
          break;
        case 'cradle':
          x = side * (0.15 + 0.37 * z - 0.15 * p);
          y = -0.29 + z * 0.51;
          size = 0.27 + z * 0.25;
          roll = side * (0.74 - 0.8 * p);
          break;
      }
      if (close) {
        if (count === 1) {
          x = -0.08;
          y = -0.04;
          size = Math.min(0.83, size * 1.6);
        } else if (feature === 'city') {
          y -= 0.045;
          size *= 1.33;
        } else size *= 1.18;
      }
      const width = Math.min(u * size, image.frame.cutWidth * 1.12);
      image
        .setVisible(true)
        .setPosition(w * 0.5 + x * u, h * 0.45 + y * u)
        .setDisplaySize(width, (width * image.height) / image.width)
        .setRotation(roll)
        .setAlpha(alpha);
    }
    ship.place(
      w * 0.5 + u * (feature === 'contact' ? -0.17 : 0.12),
      h * 0.6,
      u * (0.31 - 0.16 * p),
      -0.32 * (1 - p),
      0.37,
      close ? 0 : fade
    );
    return t;
  }
  return {
    title,
    draw,
    finish() {
      scene.cameras.main.setAlpha(1);
      seen.add(level);
      forecast?.destroy();
      for (const image of cast) image.destroy();
    },
  };
}
