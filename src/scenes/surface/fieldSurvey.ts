import type { Atlas } from '@/config/atlas';
import { hints, temperaments } from '@/config/fieldGuide';
import type { Steering } from '@/systems/exploration/rover';
import { stationReply } from '@/systems/narrative/consequences';
import { activities } from '@/systems/exploration/sights';
import { touchControls } from './panels';
import { studyNote } from '@/systems/exploration/journal';
import { flags, site } from '@/config/discoveries';
import type { SurveyTools } from '@/systems/exploration/surveyTools';
import type { Frontier } from '@/systems/exploration/frontier';
import { regions } from '@/config/regions';
import { minerals } from '@/config/surfaces';
import { nightLetter } from './nightLetter';
import { encounter } from './encounter';
import { audioManager } from '@/systems/AudioManager';
import { beyondFalls } from '@/systems/exploration/forces';
import type { Guest } from './wonders/wonder';
import type { Journey } from '@/systems/exploration/journey';
import { guidance, automaticDiscovery } from '@/systems/exploration/guidance';
import { cargo, regionAt, siteName } from '@/systems/exploration/survey';
import { hourForPhase, type FieldTripState } from '@/systems/exploration/fieldTrip';
import type { PlayerStateData } from '@/systems/PlayerState';
import type { discoveryLedger } from '@/systems/exploration/discoveryLedger';
import type { notices } from './notices';

interface SurveyActions {
  setHour(hour: number): void;
  wonderStep(): void;
  board(): void;
  sight(region: 0 | 1, complete: () => void): void;
}

export function fieldSurvey(
  {
    tools,
    points,
    trip,
    log,
    messages,
    history,
    frontier,
    snapshot,
    guest,
  }: {
    tools: SurveyTools;
    points: number[];
    trip: FieldTripState;
    log: ReturnType<typeof discoveryLedger>;
    messages: ReturnType<typeof notices>;
    history?: PlayerStateData;
    frontier: Frontier;
    snapshot: Atlas;
    guest?: Guest;
  },
  actions: SurveyActions
) {
  const { journey } = tools;
  const { rover, plan } = journey;
  const { world } = rover;
  const { note } = messages;
  const story = encounter(tools, messages, history?.ferry, log, frontier);
  const listen = nightLetter(tools.level, snapshot, journey, messages);
  let scanTime = 2;
  let loading = 0;
  let reply = 0;
  const [name, , , answer] = temperaments[world.event];
  function contact() {
    const visitor = guest?.current?.visitor;
    if (!visitor || visitor.leaving || tools.tracking || journey.riding || !(messages.quiet || messages.onAir))
      return '';
    if (reply > 0) return answer;
    if (visitor.waiting && visitor.wary) return 'Slow down · Let it come closer';
    if (visitor.waiting && visitor.warmth < 0.8) return name + ' · Listening';
    if (visitor.inviting)
      return (
        name + (visitor.familiar ? ' · Remembers you' : ' · Hold ' + (touchControls() ? 'action' : 'E') + ' to call')
      );
    return '';
  }
  let owed: boolean | undefined;
  function chime(i: number) {
    audioManager.playDiscoveryNote(world.chord[i % 3], 0.42);
  }
  function stepChime(i: number) {
    // At the ferry and shelter the lamp itself plays the stop cue.
    if (!journey.atLamp || journey.riding || journey.lampMs >= journey.cycleMs) chime(i);
  }
  function guide(hour: number, sweeping = false) {
    return guidance({ journey, points, mask: log.mask, hour, trip, sweeping, journal: log.journal, tools });
  }
  // A record and its note are immediate. The sky answers once it is free.
  function reveal(chime = true) {
    if (watched()) owed = chime;
    else story.reveal(chime);
  }
  /** A living wonder has the picture to itself, so a find only gets a line in the bearing row. */
  function watched() {
    return !!guest?.current?.visitor.active;
  }
  /** News that comes by itself must not cover a living wonder. The Journal keeps its story. */
  function tell(name: string, title: string, text: string) {
    if (watched()) messages.recorded(name);
    else note(title, text);
  }
  function settle() {
    if (owed === undefined || watched()) return;
    story.reveal(owed);
    owed = undefined;
  }
  function recover(index: number, name: string, text: string) {
    const award = log.recover(index);
    if (index === site.wonder || index === site.secret) reveal(index === site.secret);
    const title = name + (award ? '  /  ' + award : '');
    // The step that the pilot is working on keeps its card.
    if (index === site.wonder) note(title, text);
    else tell(name, title, text);
  }
  function report(event: ReturnType<Journey['step']>) {
    if (event === 'answer') tools.sweep = 1;
    if (event === 'echo') recover(site.secret, regions[world.event][4], regions[world.event][5]);
    if (event === 'next' && !(log.mask & flags.wonder)) actions.wonderStep();
    if (event === 'wonder') recover(site.wonder, plan.name, plan.memory);
    if (event === 'circuit') recover(site.circuit, 'Full circuit', hints.lapComplete);
  }
  function nextAction(label: string, instruction: string) {
    return touchControls() ? 'Tap ' + label + ' to continue.' : 'Tap E again to ' + instruction + '.';
  }
  function discover(index: number, paired = false) {
    const award = log.recover(index);
    const mineral = index === site.sampleA || index === site.sampleB;
    if (mineral) rover.kit = cargo(log.book);
    chime(index);
    // Keep recording while the crew talks. Reading a road sign never stops the vehicle.
    const name = index === site.station ? trip.plan.name : siteName(world, index);
    // A held sweep can finish just after the rover crosses Solarite.
    const crossing = mineral && world.event === 'embers' && journey.current?.[1] === 'sweep' && journey.inRange;
    if (paired || crossing || watched() || !messages.quiet) return messages.recorded(name);
    const text = mineral
      ? minerals[world.samples[index - site.sampleA]]
      : index === site.station
        ? trip.plan.result + ' ' + stationReply(history?.rescues)
        : world.log[index];
    note(name + (award ? '  ·  ' + award : ''), text, mineral ? 2.5 : 5);
  }
  function interact(hour: number) {
    const focus = guide(hour);
    scanTime = 0;
    switch (focus.action) {
      case 'echo':
        journey.toggleEcho();
        messages.clearNote();
        if (journey.riding) chime(0);
        return;
      case 'sight': {
        const { region } = focus;
        const [, when, title, detail] = tools.sights.places[region];
        rover.speed = 0;
        if (focus.wait) {
          actions.setHour(hourForPhase(when));
          note(title, (region === 2 ? '' : detail + ' ') + nextAction(activities[region], hints.sightNext[region]), 5);
          return;
        }
        if (region === 2) {
          tools.sights.record(region);
          reveal();
          return note(title, detail);
        }
        if (region === 0) reveal();
        actions.sight(region, () => {
          tools.sights.record(region);
          if (region === 1) reveal();
          else chime(region);
          note(title, region === 0 ? hints.view : detail);
        });
        return;
      }
      case 'board':
        return actions.board();
      case 'station':
        chime(site.station);
        return note(trip.plan.name, trip.plan.result);
      case 'study':
        chime(1);
        return note(plan.species, studyNote(world));
      case 'listen':
        return report(journey.advance(stepChime));
      case 'hint':
        chime(0);
        return note('Bearing', focus.hint, 4);
    }
  }
  return {
    guide,
    contact,
    sweep(hour: number) {
      tools.pulse();
      const focus = guide(hour, true);
      const visitor = guest?.current?.visitor;
      if (!focus.hold) visitor?.call();
      // A call must not start a competing flight or redirect a guide already in the air.
      const calling = !focus.hold && visitor?.waiting && !tools.tracking;
      if (!calling && (focus.guideDistance || !tools.tracking)) tools.guideTo(focus.guideDistance);
      if (focus.hold) return report(journey.advance(chime));
      const direction = focus.distance ?? 0;
      audioManager.playDiscoveryNote(
        world.chord[0] + 12,
        0.35,
        0,
        'sine',
        Math.max(-1, Math.min(1, direction / tools.range))
      );
      note(!calling && focus.guideDistance ? 'Follow the ' + plan.species : 'Survey sweep', focus.hint, 3);
    },
    interact,
    get eventTime() {
      return story.elapsed;
    },
    get scanTime() {
      return scanTime;
    },
    get swell() {
      return !!frontier.kind || story.elapsed < 14;
    },
    takeCompletion() {
      // The finale clears every message, so the last one gets its reading time first.
      const read = messages.quiet && !messages.guidance(false);
      return !watched() && read && story.elapsed >= 14 && log.takeCompletion();
    },
    drive(dt: number, hour: number, input: Steering, weather: number) {
      rover.step(dt, input, weather, hour);

      const event = journey.step(dt, hour, stepChime);
      tools.update(dt, hour);
      const here = regionAt(rover.x);
      log.visit(here);
      const manoeuvre = rover.skill(dt);
      if (manoeuvre) {
        const reward = log.award('skills');
        if (reward) {
          stepChime(2);
          if (watched()) messages.receipt(manoeuvre + ' · ' + reward);
          else if (messages.quiet) note(manoeuvre, reward, 2);
        }
      }
      const visitor = guest?.current?.visitor;
      if (!visitor) loading += dt;
      else if (loading) {
        // Spend the drive time before the module arrived on the wait, never on an unseen appearance.
        visitor.step(loading, hour, 0, false);
        loading = 0;
      }
      if (!journey.riding && event !== 'echo') story.step(dt, here, hour, visitor?.active);
      // The arrival exchange can start during a sign, or the sign during the exchange.
      const clear = messages.quiet || (messages.onAir && story.elapsed < 14);
      visitor?.step(
        dt,
        hour,
        rover.speed,
        clear && !frontier.kind && !frontier.moments.kind && !journey.riding && event !== 'echo',
        // The scripted route of a world has its own animals and its own quiet.
        journey.riding || event === 'echo' || (world.event === 'shoal' ? beyondFalls(rover.x) > 0 : journey.inside > 0)
      );
      reply = Math.max(0, reply - dt);
      if (visitor?.respond(dt, rover, hour, weather)) {
        reply = 3;
        tools.follow(hour);
        audioManager.playDiscoveryNote(world.chord[2] + 12, 0.18);
      }
      if (tools.close && tools.friendly && !(log.mask & flags.wildlife)) {
        const award = log.recover(site.wildlife);
        chime(1);
        if (messages.quiet) tell(plan.species, plan.species + (award ? ' · ' + award : ''), studyNote(world));
      }
      if (trip.approach(rover.x, rover.listening)) discover(site.station);
      const pickup = event === 'echo' ? undefined : automaticDiscovery(journey, points, log.mask, hour);
      if (pickup === site.secret) report('echo');
      else if (pickup !== undefined) discover(pickup, event === 'wonder');
      report(event);
      settle();
      const quiet = Math.abs(rover.speed) < 1 && !input.lift && !journey.riding;
      if (!visitor?.active) listen(dt, hour, quiet);
      if (quiet && contact()) return false;
      // The controls fade for a parked pilot, but come back when there is a line to read.
      if (!quiet || !messages.guidance(false)) return quiet;
      const { bearing, hold } = guide(hour);
      return !messages.guidance(!!bearing || !!hold);
    },
    /** A show, a framed view or the way home takes over, so the aurora bows out. A framed view still gets its answer. */
    part(dt: number, framing = false) {
      guest?.current?.visitor.part(dt);
      if (framing) settle();
    },
    tick(dt: number) {
      story.tick(dt);
      messages.tick(dt);
      scanTime += dt;
    },
  };
}
