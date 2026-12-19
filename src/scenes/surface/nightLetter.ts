import type { Atlas } from '@/config/atlas';
import { getLevelConfig } from '@/config/LevelsConfig';
import { letterPair, nightSky } from '@/systems/exploration/nightSky';
import type { Journey } from '@/systems/exploration/journey';
import { audioManager } from '@/systems/AudioManager';
import type { notices } from './notices';

export function nightLetter(level: number, atlas: Atlas, journey: Journey, messages: ReturnType<typeof notices>) {
  const listen = nightSky(level, atlas, journey);
  let pending = false;
  return (dt: number, hour: number, quiet: boolean) => {
    if (listen(dt, hour, quiet)) pending = true;
    if (!pending || !messages.quiet || journey.riding) return;
    pending = false;
    const { name, other, local } = letterPair(level);
    const paired = atlas.letters[other[0] - 1];
    messages.note(
      name +
        ' · ' +
        (atlas.letters.every(Boolean)
          ? 'Starlight for Ace hulls'
          : paired
            ? 'Letters joined'
            : 'Paired with ' + getLevelConfig(other[0]).planetName),
      local[1],
      7,
      true
    );
    const chord = journey.rover.world.chord;
    audioManager.playDiscoveryNote(chord[1], 0.24);
    audioManager.playDiscoveryNote(chord[2], 0.21, 0.48);
    if (paired) audioManager.playDiscoveryNote(chord[0] + 12, 0.19, 1.15);
  };
}
