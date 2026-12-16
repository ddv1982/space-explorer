import { stationReply } from '@/systems/narrative/consequences';
import { activities } from '@/systems/exploration/sights';
import { touchControls } from './panels';
import { studyNote } from '@/systems/exploration/journal';
import { flags, links, site } from '@/config/discoveries';
import type { SurveyTools } from '@/systems/exploration/surveyTools';
import { regions, type Region } from '@/config/regions';
import { minerals } from '@/config/surfaces';
import { radioSetting } from '@/config/story/chapters';
import { audioManager } from '@/systems/AudioManager';
import type { Journey } from '@/systems/exploration/journey';
import { guidance } from '@/systems/exploration/guidance';
import { cargo, offsetTo, regionAt, siteName } from '@/systems/exploration/survey';
import { hiddenPass, type HiddenPass } from '@/systems/exploration/pass';
import { hourForPhase, type FieldTripState } from '@/systems/exploration/fieldTrip';
import type { PlayerStateData } from '@/systems/PlayerState';
import type { fieldLog } from './fieldLog';
import type { notices } from './notices';

const roadside: readonly number[] = [site.first, site.second, site.sampleA, site.sampleB];

interface SurveyActions {
  setHour(hour: number): void;
  trailStep(): void;
  board(): void;
  tune(done: () => void): void;
  junction(): void;
  sight(region: Region, complete: () => void): void;
  resetTrack(): void;
}

export function fieldSurvey(
  tools: SurveyTools,
  points: number[],
  trip: FieldTripState,
  log: ReturnType<typeof fieldLog>,
  messages: ReturnType<typeof notices>,
  history: PlayerStateData | undefined,
  actions: SurveyActions
) {
  const { journey } = tools;
  const { rover, plan } = journey;
  const { world } = rover;
  const { note } = messages;
  const shelter =
    world.event !== 'beacon'
      ? undefined
      : history?.ferry === 'safe'
        ? 'Lark answers. The children have painted your ship on the shelter wall.'
        : history?.ferry === 'missing'
          ? 'A count stops halfway through. The mooring light stays on.'
          : undefined;
  let pass: HiddenPass | undefined;
  let eventTime = 99,
    scanTime = 2;
  function chime(i: number) {
    audioManager.playDiscoveryNote(world.chord[i % 3], 0.42);
  }
  function guide(hour: number, sweeping = false) {
    return guidance({ journey, points, mask: log.mask, hour, trip, pass, sweeping, journal: log.journal, tools });
  }
  function recover(index: number, name: string, text: string) {
    const award = log.recover(index);
    if (index === site.station || index === site.relay || index === site.wonder) {
      eventTime = 0;
      audioManager.setMusicIntensity(0.75);
    }
    if (index === site.relay && radioSetting.get() !== 'off') return messages.speak(world.line);
    note(name + (award ? '  /  ' + award : ''), text);
  }
  function endPass(back: boolean) {
    if (!pass) return;
    const goal = back ? pass.from : pass.destination;
    const home = pass.destination === rover.landing;
    if (home && !back) tools.sights.record(2);
    pass = undefined;
    rover.relocate(goal);
    actions.resetTrack();
    note(
      regions[world.event][regionAt(goal)],
      back
        ? 'Back on the main route.'
        : home
          ? 'Your ship is waiting. Board when you’re ready.'
          : 'The passage opens. Scan to investigate.'
    );
  }
  function takePass(home = false) {
    if (pass) return endPass(true);
    tools.sweep = 0;
    tools.guideTo();
    journey.shortcut();
    pass = hiddenPass(rover.x, points, home ? rover.landing : undefined);
    rover.relocate(pass.mouth);
    rover.direction = pass.direction;
    actions.resetTrack();
    note(
      home ? 'Way home' : trip.plan.name,
      'Follow the light ' + (pass.direction > 0 ? 'east' : 'west') + '. Exit turns back.'
    );
  }
  function report(event: ReturnType<Journey['step']>) {
    if (event === 'next') actions.trailStep();
    if (event === 'wonder') recover(site.wonder, plan.name, plan.memory);
    if (event === 'circuit')
      recover(site.circuit, 'Full circuit', 'Your landing lights are ahead. Board here or keep exploring.');
    if (event === 'exit' && (!journey.completed || messages.quiet))
      note('Main route', regions[world.event][regionAt(rover.x)], 2);
  }
  function leaveTrail() {
    journey.leave();
    report('exit');
  }
  function nextAction(label: string, instruction: string) {
    return touchControls() ? 'Tap ' + label + ' to continue.' : 'Tap E again to ' + instruction + '.';
  }
  function enterTrail() {
    journey.enter();
    actions.trailStep();
    if (journey.current[1] === 'note')
      plan.steps.forEach(([offset], i) =>
        audioManager.playDiscoveryNote(world.chord[Math.sign(offset) + 1], 0.45, i * 0.55)
      );
    else chime(0);
  }
  // The pad provides a direct approach. Ordinary exploration still uses
  // both physical gates. No shortcut can turn a partial lap into a circuit.
  function launchTrail(hour: number) {
    tools.guideTo();
    journey.approachTrail();
    const gate = guide(hour);
    if (gate.action === 'clock') actions.setHour(gate.hour);
    enterTrail();
    note(plan.name, (rover.direction > 0 ? 'Head right. ' : 'Head left. ') + journey.current[2], 4);
  }
  function collect(index: number, automatic = false) {
    chime(index);
    // Keep radio captions during automatic pickups. Explicit taps show the requested log.
    if (automatic && messages.speaking) log.recover(index);
    else
      recover(
        index,
        siteName(world, index),
        index < site.sampleA ? world.log[index] : minerals[world.samples[index - site.sampleA]]
      );
    if (index >= site.sampleA) rover.kit = cargo(log.book);
  }
  function passBy() {
    for (const i of roadside) {
      if (log.mask & (1 << i)) continue;
      const landmark = i < site.relay;
      if (landmark && Math.abs(rover.speed) > 20) continue;
      const distance = Math.abs(offsetTo(rover.x, points[i]));
      if (landmark ? distance >= rover.scanRange : distance > 68) continue;
      scanTime = 0;
      collect(i, true);
      return;
    }
  }
  function interact(hour: number) {
    const focus = guide(hour);
    scanTime = 0;
    switch (focus.action) {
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
        if (region === 0) eventTime = 0;
        actions.sight(region, () => {
          if (region !== 2) tools.sights.record(region);
          if (region !== 0) eventTime = 0;
          chime(region);
          if (region === 2) takePass(true);
          else note(title, region === 0 ? 'View recorded in your Journal.' : detail);
        });
        return;
      }
      case 'exit':
        if (pass) return endPass(true);
        return leaveTrail();
      case 'board':
        return actions.board();
      case 'pass':
        return actions.junction();
      case 'clock':
        rover.speed = 0;
        actions.setHour(focus.hour);
        return note(plan.name, 'Trail open. ' + nextAction('Enter trail', 'enter the trail'), 4);
      case 'enter':
        return enterTrail();
      case 'study':
        chime(1);
        return recover(site.wildlife, plan.species, studyNote(world));
      case 'listen':
        return report(journey.advance(chime));
      case 'hint':
        chime(0);
        return note('Bearing', focus.hint, 4);
      case 'site':
        break;
    }
    const index = focus.index;
    if (roadside.includes(index)) {
      rover.speed = 0;
      return collect(index);
    }
    audioManager.playDiscoveryNote(world.chord[index % 3], 0.65);
    if (index === site.station) {
      if (trip.progress === 1) {
        rover.speed = 0;
        return actions.junction();
      }
      const result = trip.observe(rover, hour);
      if (result !== 'restored') return note(trip.plan.name, result === 'retry' ? trip.clue : guide(hour).hint);
    }
    rover.speed = 0;
    const name = siteName(world, index);
    if (index === site.relay && !(log.mask & flags.relay)) {
      if ((log.mask & links) !== links) return note(name, focus.hint);
      return actions.tune(() => recover(index, name, world.log[index]));
    }
    const detail =
      index === site.secret
        ? (shelter ?? regions[world.event][5])
        : index === site.station
          ? (shelter ?? trip.plan.result + ' ' + stationReply(history?.rescues))
          : world.log[index];
    recover(index, name, detail);
  }
  return {
    guide,
    launchTrail,
    leaveTrail,
    sweep(hour: number) {
      if (pass) return note('Hidden pass', touchControls() ? 'Tap Exit to turn back.' : 'Tap E to turn back.', 3);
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
      if (journey.onTrail && journey.inRange && journey.current?.[1] === 'sweep') report(journey.advance(chime));
      else note(focus.guideDistance ? 'Follow the ' + plan.species : 'Survey sweep', focus.hint, 3);
    },
    interact,
    takePass,
    endPass,
    get pass() {
      return pass;
    },
    get eventTime() {
      return eventTime;
    },
    get scanTime() {
      return scanTime;
    },
    drive(dt: number, hour: number) {
      if (pass) {
        const left = pass.remaining(rover.x);
        if (left <= 0 || left > 695) endPass(left > 695);
        return;
      }
      const event = journey.step(dt, hour, chime);
      tools.update(dt, hour);
      const here = regionAt(rover.x);
      if (!journey.onTrail && log.visit(here) && messages.quiet)
        note(regions[world.event][here], 'New landing charted. You can fly here directly next time.', 4);
      if (!event && !journey.onTrail) passBy();
      report(event);
    },
    tick(dt: number) {
      eventTime += dt;
      scanTime += dt;
      if (eventTime >= 14 && eventTime - dt < 14) audioManager.setMusicIntensity(0.35);
    },
  };
}
