import { flags } from '@/config/discoveries';
import { regions, type Region } from '@/config/regions';
import { regionAt } from '@/systems/exploration/survey';
import { relabel } from '@/ui/cinematic';
import { homecoming, requestDeparture } from './departure';
import type { celebration } from './celebration';
import type { controls } from './controls';
import type { createFieldMenus } from './fieldMenus';
import type { fieldSurvey } from './fieldSurvey';
import type { surfaceFlight } from './flight';
import type { surfaceScore } from './music';
import type { soundscape } from './soundscape';
import type { Visit } from './visit';

export interface FlightSession {
  visit: Visit;
  still: boolean;
  hud: ReturnType<typeof controls>;
  passage: ReturnType<typeof surfaceFlight>;
  music: ReturnType<typeof surfaceScore>;
  ambience: ReturnType<typeof soundscape>;
  show: ReturnType<typeof celebration>;
}

export type FieldRecords = Pick<Parameters<typeof fieldSurvey>[0], 'tools' | 'log' | 'messages' | 'snapshot'>;

export function flightTransitions(
  { region, exit }: { region: Region; exit(): void },
  { visit, hud, passage, music, ambience, show, still }: FlightSession,
  { tools, log, messages, snapshot }: FieldRecords,
  menus: ReturnType<typeof createFieldMenus>,
  title: HTMLElement,
  ship: string,
  dashboard: () => void
) {
  const { journey } = tools;
  const { rover } = journey;
  const { world } = rover;
  function land() {
    passage.park();
    hud.clear();
    log.arrive();
    title.hidden = hud.skip.hidden = true;
    hud.bar.hidden = false;
    visit.drive();
    tools.update(0, visit.hour);
    dashboard();
    const area = regions[world.event];
    let clue = journey.plan.arrival;
    if (region === 1) clue = log.journal & flags.station ? world.front.result : area[3];
    if (region === 2) clue = world.clues[2];
    messages.note(area[regionAt(rover.x)], clue, 5);
  }

  function reprise() {
    ambience?.idle();
    music.reprise();
  }
  function celebrate(reason: 'board' | 'discovery' | 'replay' = 'discovery', award = '') {
    reprise();
    visit.celebrate(reason === 'board');
    show.start(reason === 'replay' ? undefined : snapshot.completed, award);
  }
  function endShow() {
    show.stop();
    if (visit.endShow()) depart(true, false);
    else menus.close();
  }

  function recall(boarding = false) {
    requestDeparture(boarding, log, menus, () => {
      const cut = journey.plan.path === 'inversion' && journey.inWonder;
      menus.close();
      reprise();
      messages.clear();
      if (cut) rover.relocate(rover.x);
      if (boarding) {
        const award = homecoming(tools, log, messages, ship, still);
        if (award !== undefined) return celebrate('board', award);
      }
      visit.depart();
      depart(boarding, cut);
    });
  }
  function depart(boarding: boolean, cut: boolean) {
    hud.bar.hidden = true;
    hud.skip.hidden = false;
    relabel(hud.skip, 'Skip departure');
    tools.save();
    passage.depart(boarding, cut);
  }
  function finish() {
    if (!visit.finish()) return;
    passage.stop();
    exit();
  }
  return { land, celebrate, endShow, recall, finish };
}
