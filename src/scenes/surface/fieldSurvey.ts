import type { Steering } from '@/systems/exploration/rover';
import { stationReply } from '@/systems/narrative/consequences';
import { activities } from '@/systems/exploration/sights';
import { touchControls } from './panels';
import { studyNote } from '@/systems/exploration/journal';
import { flags, site } from '@/config/discoveries';
import type { SurveyTools } from '@/systems/exploration/surveyTools';
import type { Frontier } from '@/systems/exploration/frontier';
import { regions, type Region } from '@/config/regions';
import { minerals } from '@/config/surfaces';
import { encounter } from './encounter';
import { audioManager } from '@/systems/AudioManager';
import type { Journey } from '@/systems/exploration/journey';
import { guidance, automaticDiscovery } from '@/systems/exploration/guidance';
import { cargo, regionAt, siteName } from '@/systems/exploration/survey';
import { hiddenPass } from '@/systems/exploration/pass';
import { hourForPhase, type FieldTripState } from '@/systems/exploration/fieldTrip';
import type { PlayerStateData } from '@/systems/PlayerState';
import type { discoveryLedger } from '@/systems/exploration/discoveryLedger';
import type { notices } from './notices';

interface SurveyActions {
  setHour(hour: number): void;
  wonderStep(): void;
  board(): void;
  junction(): void;
  sight(region: Region, complete: () => void): void;
  resetTrack(): void;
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
  }: {
    tools: SurveyTools;
    points: number[];
    trip: FieldTripState;
    log: ReturnType<typeof discoveryLedger>;
    messages: ReturnType<typeof notices>;
    history?: PlayerStateData;
    frontier: Frontier;
  },
  actions: SurveyActions
) {
  const { journey } = tools;
  const { rover, plan } = journey;
  const { world } = rover;
  const { note } = messages;
  const story = encounter(tools, messages, history?.ferry, log, frontier);
  let scanTime = 2;
  function chime(i: number) {
    audioManager.playDiscoveryNote(world.chord[i % 3], 0.42);
  }
  function guide(hour: number, sweeping = false) {
    return guidance({ journey, points, mask: log.mask, hour, trip, sweeping, journal: log.journal, tools });
  }
  function recover(index: number, name: string, text: string) {
    const award = log.recover(index);
    if (index === site.wonder || index === site.secret) story.reveal();
    note(name + (award ? '  /  ' + award : ''), text);
  }
  function endPass(back: boolean) {
    const { pass } = rover;
    if (!pass) return;
    const goal = back ? pass.from : pass.destination;
    const home = pass.destination === rover.landing;
    if (home && !back) tools.sights.record(2);
    rover.pass = undefined;
    rover.relocate(goal);
    actions.resetTrack();
    note(
      regions[world.event][regionAt(goal)],
      back
        ? 'Back on the main route.'
        : home
          ? 'Your ship is waiting. Board when you’re ready.'
          : 'The passage opens onto the far side of the world.'
    );
  }
  function takePass(home = false) {
    if (rover.pass) return endPass(true);
    tools.sweep = 0;
    tools.guideTo();
    journey.shortcut();
    const pass = hiddenPass(rover.x, points, home ? rover.landing : undefined);
    rover.pass = pass;
    rover.relocate(pass.mouth);
    rover.direction = pass.direction;
    actions.resetTrack();
    note(
      home ? 'Way home' : trip.plan.name,
      'Follow the light ' + (pass.direction > 0 ? 'east' : 'west') + '. Exit turns back.'
    );
  }
  function report(event: ReturnType<Journey['step']>) {
    if (event === 'answer') tools.sweep = 1;
    if (event === 'echo') recover(site.secret, regions[world.event][4], regions[world.event][5]);
    if (event === 'next' && !(log.mask & flags.wonder)) actions.wonderStep();
    if (event === 'wonder') recover(site.wonder, plan.name, plan.memory);
    if (event === 'circuit')
      recover(site.circuit, 'Full circuit', 'Back at your landing site. Return to orbit or keep exploring.');
  }
  function nextAction(label: string, instruction: string) {
    return touchControls() ? 'Tap ' + label + ' to continue.' : 'Tap E again to ' + instruction + '.';
  }
  function discover(index: number) {
    const award = log.recover(index);
    const mineral = index === site.sampleA || index === site.sampleB;
    if (mineral) rover.kit = cargo(log.book);
    chime(index);
    // Keep recording while the crew talks. Reading a road sign never stops the vehicle.
    if (!messages.quiet) return;
    const name = index === site.station ? trip.plan.name : siteName(world, index);
    const text = mineral
      ? minerals[world.samples[index - site.sampleA]]
      : index === site.station
        ? trip.plan.result + ' ' + stationReply(history?.rescues)
        : index === site.secret
          ? regions[world.event][5]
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
          note(
            title,
            detail +
              ' ' +
              nextAction(activities[region], ['frame the view', 'start repairs', 'see the shortcut'][region]),
            5
          );
          return;
        }
        if (region === 0) story.reveal();
        actions.sight(region, () => {
          if (region !== 2) tools.sights.record(region);
          if (region !== 0) story.reveal();
          chime(region);
          if (region === 2) takePass(true);
          else note(title, region === 0 ? 'View recorded in your Journal.' : detail);
        });
        return;
      }
      case 'exit':
        return endPass(true);
      case 'board':
        return actions.board();
      case 'pass':
        return actions.junction();
      case 'study':
        chime(1);
        return note(plan.species, studyNote(world));
      case 'listen':
        return report(journey.advance(chime));
      case 'hint':
        chime(0);
        return note('Bearing', focus.hint, 4);
    }
  }
  return {
    guide,
    sweep(hour: number) {
      if (rover.pass) return note('Hidden pass', touchControls() ? 'Tap Exit to turn back.' : 'Tap E to turn back.', 3);
      tools.pulse();
      const focus = guide(hour, true);
      tools.guideTo(focus.guideDistance);
      const direction = focus.distance ?? 0;
      audioManager.playDiscoveryNote(
        world.chord[0] + 12,
        0.35,
        0,
        'sine',
        Math.max(-1, Math.min(1, direction / tools.range))
      );
      if (focus.hold) report(journey.advance(chime));
      else note(focus.guideDistance ? 'Follow the ' + plan.species : 'Survey sweep', focus.hint, 3);
    },
    interact,
    takePass,
    endPass,
    get pass() {
      return rover.pass;
    },
    get eventTime() {
      return story.elapsed;
    },
    get scanTime() {
      return scanTime;
    },
    get swell() {
      return (!!frontier.kind && !rover.pass) || story.elapsed < 14;
    },
    takeCompletion() {
      return messages.quiet && story.elapsed >= 14 && log.takeCompletion();
    },
    drive(dt: number, hour: number, input: Steering, weather: number) {
      rover.step(dt, input, journey.floats(story.elapsed, trip), weather);

      const { pass } = rover;
      if (pass) {
        const left = pass.remaining(rover.x);
        if (left <= 0 || left > 695) endPass(left > 695);
        return false;
      }
      const event = journey.step(dt, hour, chime);
      tools.update(dt, hour);
      const here = regionAt(rover.x);
      log.visit(here);
      const manoeuvre = rover.skill(dt);
      if (manoeuvre) {
        const reward = log.award('skills');
        if (reward) {
          chime(2);
          if (messages.quiet) note(manoeuvre, reward, 2);
        }
      }
      if (!journey.riding && event !== 'echo') story.step(dt, here, hour);
      if (tools.close && tools.friendly && !(log.mask & flags.wildlife)) {
        const award = log.recover(site.wildlife);
        chime(1);
        if (messages.quiet) note(plan.species + (award ? ' · ' + award : ''), studyNote(world));
      }
      if (trip.approach(rover.x, rover.listening)) discover(site.station);
      const pickup = automaticDiscovery(rover, points, log.mask);
      if (pickup !== undefined) discover(pickup);
      report(event);
      return Math.abs(rover.speed) < 1 && !input.lift && !journey.riding;
    },
    tick(dt: number) {
      story.tick(dt);
      messages.tick(dt);
      scanTime += dt;
    },
  };
}
