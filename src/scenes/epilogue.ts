import type Phaser from 'phaser';
import { story } from '@/config/story/catalog';
import { surveysFound } from '@/config/expedition';
import type { Homecoming } from '@/films/endings';
import type { PlayerStateData } from '@/systems/PlayerState';
import { resolution } from '@/systems/narrative/consequences';
import type { Shot } from '@/systems/narrative/epilogue';
import { returnFlight } from '@/systems/narrative/returnFlight';

/** Everybody the last film has to find a place for. */
export function homecoming(state: PlayerStateData, shots: Shot[]): Homecoming {
  const { veyra, korven, family, guides } = returnFlight(state);
  const { ferry } = state;
  return {
    ending: resolution(state).id,
    views: [...shots.map(({ view }) => view), ...story.credits.map(() => 'credit' as const)],
    convoys: guides + surveysFound(state.rescues ?? 0),
    veyra,
    korven,
    ferry: ferry === 'safe' || ferry === 'missing' ? ferry : undefined,
    family,
  };
}

// Begin streaming during the first exchange. Only cut to a painting if it is
// ready on the first frame of the shot. A late download leaves the orbit intact.
export function homeward(scene: Phaser.Scene, shots: Shot[]) {
  // The scene loader can finish a file after a skip. Own the pending
  // image callbacks here so only this visit can install its textures.
  const images = new Map<string, HTMLImageElement>();
  function load(key: string, url: string, frames?: Phaser.Types.Textures.SpriteSheetConfig) {
    const image = new Image();
    images.set(key, image);
    image.onload = () => {
      if (frames) scene.textures.addSpriteSheet(key, image, frames);
      else scene.textures.addImage(key, image);
    };
    image.src = url;
  }
  for (const { level, wildlife } of shots) {
    if (!level) continue;
    const key = 'shore-' + level;
    load(key, '/assets/surfaces/' + level + '.webp');
    if (wildlife) {
      const { speciesFrame, event } = story.harbour.shores[level - 1];
      load(key + '-life', '/assets/wildlife/' + event + '.webp?w=' + speciesFrame.frameWidth, speciesFrame);
    }
  }
  scene.events.once('shutdown', () => {
    for (const [key, image] of images) {
      image.onload = null;
      if (scene.textures.exists(key)) scene.textures.remove(key);
    }
  });
  let sky: Phaser.GameObjects.Image | undefined;
  const pair: Phaser.GameObjects.Image[] = [];
  let previous: number | undefined;
  return (level: number | undefined, p: number, time: number) => {
    if (level !== previous) {
      previous = level;
      sky?.destroy();
      sky = undefined;
      for (const wing of pair) wing.destroy();
      pair.length = 0;
      const key = 'shore-' + level;
      if (level && scene.textures.exists(key)) {
        sky = scene.add.image(0, 0, key).setDepth(8);
        if (scene.textures.exists(key + '-life')) {
          for (let i = 0; i < 2; i++) pair.push(scene.add.image(0, 0, key + '-life', 0).setDepth(9));
        }
      }
    }
    if (!sky || !level) return false;
    const { width: w, height: h } = scene.scale;
    const wide = w > h;
    const span = Math.min(w, h);
    const scale = Math.max(w / sky.width, h / sky.height) * (1.13 - 0.1 * p);
    sky.setPosition(w / 2, h / 2).setScale(scale);
    const { beat, aquatic, event } = story.harbour.shores[level - 1];
    const altitude = aquatic ? (wide ? 0.69 : 0.54) : wide ? 0.44 : 0.36;
    pair.forEach((v, i) => {
      const cycle = time * beat + i * 0.37;
      const x = w * (wide ? 0.74 : 0.56) + span * (0.22 * p - 0.05 - i * 0.21);
      const y = h * altitude + span * ((i - p) * 0.09 + Math.sin(cycle * 3) * 0.012);
      // The calf takes the lead on Mira, Korra Vale and Nacre.
      const young = aquatic || event === 'migration' ? !i : i;
      const size = span * (young ? 0.21 : 0.36);
      v.setFrame(Math.floor(cycle * 12) % 12)
        .setPosition(x, y)
        .setDisplaySize(size, size * 0.625);
    });
    return true;
  };
}
