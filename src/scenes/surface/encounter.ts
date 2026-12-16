import type { PlayerStateData } from '@/systems/PlayerState';
import { radioSetting, type Line } from '@/config/story/chapters';
import { preloadPortrait } from '../cinematics/radio';
import { story } from '@/config/story/catalog';
import { memory } from '@/config/atlas';
import { audioManager } from '@/systems/AudioManager';
import type { SurveyTools } from '@/systems/exploration/surveyTools';
import type { notices } from './notices';

export function ferryMemory(ferry: PlayerStateData['ferry']) {
  if (ferry === 'safe') return 'Lark answers. The children have painted your ship on the shelter wall.';
  if (ferry === 'missing') return 'A count stops halfway through. The mooring light stays on.';
}

// The clock belongs to the drive. A menu, tunnel or trail must never spend
// the player's listening time or start a conversation behind a prompt.
export function encounter(
  tools: SurveyTools,
  messages: ReturnType<typeof notices>,
  ferry: PlayerStateData['ferry'],
  record: (bits: number) => void
) {
  const { journey } = tools;
  const { world } = journey.rover;
  let after = world.event === 'beacon' ? ferryMemory(ferry) : undefined;
  let age = 0,
    elapsed = 99,
    started = false,
    answered = false;
  function prepare(id: Line) {
    preloadPortrait(story.script[id][0]);
    void audioManager.speech.preload(id);
  }
  prepare(world.line);

  function reveal() {
    elapsed = 0;
    audioManager.setMusicIntensity(0.75);
    world.chord.forEach((tone, i) => audioManager.playDiscoveryNote(tone, 0.24, i * 0.7));
  }
  return {
    reveal,
    get elapsed() {
      return elapsed;
    },
    step(dt: number, region: number) {
      if (!messages.quiet) return;
      if (answered) {
        if (after && elapsed >= 15) {
          messages.note(world.names[1], after);
          after = undefined;
        }
        return;
      }
      age += dt;
      if (!started && age >= 1 && (journey.departed || age >= 7)) {
        started = true;
        reveal();
        const outcome = after ? (ferry === 'safe' ? memory.safe : memory.missing) : 0;
        record((1 << region) | outcome);
        if (radioSetting.get() !== 'off') messages.speak(world.line);
        prepare(world.reply);
      } else if (started && elapsed >= 7) {
        if (radioSetting.get() !== 'off') messages.speak(world.reply);
        answered = true;
      }
    },
    tick(dt: number) {
      elapsed += dt;
      if (elapsed >= 14 && elapsed - dt < 14) audioManager.setMusicIntensity(0.35);
    },
  };
}
