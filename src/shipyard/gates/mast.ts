import { craftMaterials } from '../craft';
import { shard } from './lantern';
import { glacier, seamless } from './natural';

export const oldIce = () => ({
  ...craftMaterials({
    shell: '#c2d2da',
    coat: '#2f7f86',
    accent: '#d9803a',
    glow: '#ff9a3c',
    hot: '#ffcb7a',
    wear: 0.9,
    metalness: 0.3,
    calm: 0.4,
  }),
  ice: glacier('#4fb4e6', '#063a78'),
  deep: glacier('#1d6fc4', '#052a78'),
  rime: seamless('#e6f6ff', 0, 0.6),
});
type Ice = ReturnType<typeof oldIce>;

/** Splinters pushed up where the ice met the water, the great ones leaning away from each other. */
export const splinters = (x: number, y: number, z: number, count: number, tall: number, m: Ice, random: () => number) =>
  Array.from({ length: count }, (_, i) => {
    const out = (i - (count - 1) / 2) / count;
    const long = tall * (i % 2 ? 0.45 : 1) * (0.65 + random() * 0.5);
    return shard(
      x + out * tall * 0.75 + (random() - 0.5) * 2,
      y,
      z + (i % 2 ? 2.4 : 0),
      long,
      tall * (0.07 + random() * 0.08),
      -out * 1.3 + (random() - 0.5) * 0.24,
      i % 3 ? m.ice : m.deep
    );
  });
