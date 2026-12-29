import type { Frontier } from '@/systems/exploration/frontier';
import type { discoveryLedger } from '@/systems/exploration/discoveryLedger';
import type { PlayerStateData } from '@/systems/PlayerState';
import { radioSetting, type Line } from '@/config/story/chapters';
import { preloadPortrait } from '../cinematics/radio';
import { story } from '@/config/story/catalog';
import { memory, memoryBit } from '@/config/atlas';
import { audioManager } from '@/systems/AudioManager';
import type { SurveyTools } from '@/systems/exploration/surveyTools';
import type { notices } from './notices';

// The clock belongs to the drive. A menu or echo must never spend
// the player's listening time or start a conversation behind a prompt.
export function encounter(
  tools: SurveyTools,
  messages: ReturnType<typeof notices>,
  ferry: PlayerStateData['ferry'],
  log: ReturnType<typeof discoveryLedger>,
  frontier: Frontier
) {
  const { journey } = tools;
  const { world } = journey.rover;
  const after = world.event === 'beacon';
  let age = 0,
    elapsed = 99,
    started = false,
    answered = false;
  function prepare(id: Line) {
    preloadPortrait(story.script[id][0]);
    void audioManager.speech.preload(id);
  }
  let crossing = false,
    banter = false;
  prepare(world.line);

  function reveal(chime = true) {
    elapsed = 0;
    audioManager.setMusicIntensity(0.75);
    if (chime && !messages.onAir) world.chord.forEach((tone, i) => audioManager.playDiscoveryNote(tone, 0.24, i * 0.7));
  }
  return {
    reveal,
    get elapsed() {
      return elapsed;
    },
    step(dt: number, region: number, hour: number, visiting = false) {
      if (answered) {
        // The arrival exchange can finish, but no new crossing should compete with the visitor.
        if (visiting) return;
        const line = frontier.step(
          dt,
          hour,
          region,
          log.mask,
          messages.quiet && elapsed > 14,
          Math.abs(journey.rover.speed) > 12
        );
        if (line) {
          if (frontier.response) log.remember(memoryBit(frontier.response));
          if (radioSetting.get() !== 'off') messages.speak(line);
        }
        if (crossing !== !!frontier.kind) {
          crossing = !!frontier.kind;
          audioManager.setMusicIntensity(crossing ? 0.58 : 0.35);
        }
        if (!banter && !line && messages.quiet && elapsed > 28 && !frontier.kind && radioSetting.get() !== 'off') {
          const pilot = journey.rover;
          if (pilot.impact > 0.72) messages.speak('farSlow');
          else if (world.vehicle === 'Flight' && pilot.altitude < -18 && pilot.boosting) messages.speak('farLow');
          else return;
          banter = true;
        }
        return;
      }
      if (!messages.quiet || (!started && elapsed < 14)) return;
      age += dt;
      if (!started && age >= 1 && (journey.departed || age >= 7)) {
        started = true;
        reveal(false);
        const outcome = after ? (ferry === 'safe' ? memory.safe : ferry === 'missing' ? memory.missing : 0) : 0;
        log.record((1 << region) | outcome);
        if (radioSetting.get() !== 'off') messages.speak(world.line);
        prepare(world.reply);
      } else if (started && elapsed >= 7) {
        if (radioSetting.get() !== 'off') messages.speak(world.reply);
        answered = true;
      }
    },
    tick(dt: number) {
      elapsed += dt;
      if (elapsed >= 14 && elapsed - dt < 14) audioManager.setMusicIntensity(crossing ? 0.58 : 0.35);
    },
  };
}
