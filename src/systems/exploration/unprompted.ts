import type { SkyEvent } from '@/config/frontierEvents';
import { createSeededRandom } from '@/utils/seededRandom';
import { phase } from './fieldTrip';
import { canyon } from './geography/embers';
import { offsetTo } from './survey';
import type { SurveyTools } from './surveyTools';

const lengths = { visitor: 4, meteor: 7, prints: 6, clearing: 16 };
type Moment = keyof typeof lengths;

// Keep the radio's random stream independent. Spend a roll only on a real
// entrance, even if a guide or a conversation later cuts it short.
export function unprompted(
  seed: string,
  messages?: { readonly quiet: boolean },
  snapshot?: { readonly letters: readonly number[] }
) {
  const roll = createSeededRandom('quiet' + seed);
  let wait = 19 + roll(),
    parked = 0,
    previous: Moment | undefined,
    shower = false;
  return {
    kind: undefined as Moment | undefined,
    age: 0,
    launch: 0,
    anchor: 0,
    step(
      dt: number,
      tools: SurveyTools,
      { hour, storm }: { hour: number; storm: number },
      rainbow: number,
      blocked: boolean,
      sky?: SkyEvent
    ) {
      if (dt <= 0) return;
      const { journey } = tools;
      const { rover } = journey;
      const { x, world } = rover;
      parked = Math.abs(rover.speed) < 1 ? parked + dt : 0;
      wait -= dt;
      const night = phase(hour) === 3;
      if (sky) shower = sky === 'shower';
      if (
        blocked ||
        sky ||
        messages?.quiet === false ||
        storm > 0.2 ||
        tools.companion ||
        tools.sweep ||
        journey.riding ||
        journey.inWonder ||
        (world.event === 'embers' && canyon(x)) ||
        (parked && night && !snapshot?.letters[tools.level - 1]) ||
        (this.kind === 'meteor' && !night)
      ) {
        this.kind = undefined;
        return;
      }
      if (this.kind) {
        this.age += dt;
        if (this.kind === 'visitor' && (!parked || this.launch || this.age > 3)) this.launch += dt;
        if (this.launch >= 1 || this.age >= lengths[this.kind]) this.kind = undefined;
        return;
      }
      if (wait > 0) return;
      const next =
        parked >= 19 &&
        tools.awake &&
        !journey.canBoard &&
        Math.abs(offsetTo(x, journey.habitat)) > (journey.departed ? 1350 : 640) &&
        previous !== 'visitor'
          ? 'visitor'
          : rainbow > 0.09 && previous !== 'clearing'
            ? 'clearing'
            : world.event === 'leviathan' && x > -2400 && x < 5900 && previous !== 'prints'
              ? 'prints'
              : night && !shower && previous !== 'meteor'
                ? 'meteor'
                : undefined;
      if (!next) return;
      this.kind = previous = next;
      this.age = this.launch = 0;
      this.anchor = x + (next === 'visitor' ? 100 : rover.direction * 220);
      wait = 65 + 30 * roll();
    },
  };
}
