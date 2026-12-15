import type { Surface } from '@/config/surfaces';
import { sequence } from '@/systems/exploration/survey';
import { audioManager } from '@/systems/AudioManager';
import { h } from '@/ui/dom';
import { key } from './key';

export const hours = ['Dawn', 'Day', 'Dusk', 'Night'];
export const phase = (hour: number) => Math.floor((hour + 3) / 6 + 3) % 4;

const sundials = {
  leviathan: ['The listening dish catches the first crack of thaw.', 'Dawn'],
  clock: ['All the dock clocks have stopped at noon.', 'Day'],
  windows: ['The harbour opens when the last light fades.', 'Night'],
  suns: ['Catch the moment the two suns set together.', 'Dusk'],
  dawn: ['Recreate the moment the first lamp went dark.', 'Dawn'],
} as const;
const circuits = {
  embers: ['Vent', 'Kiln', 'Coolant'],
  beacon: ['Shelter', 'Relay', 'Orbit'],
  sails: ['Spool', 'Loom', 'Sail'],
  gravity: ['Mass', 'Field', 'Lift'],
  garden: ['Spring', 'Canal', 'Roots'],
} as const;

/** No timing checks. Every sound has a visible cue and every switch is reversible. */
export function instrument(
  world: Surface,
  level: number,
  hour: number,
  change: (time: number) => void,
  complete: () => void
) {
  const readout = h('p', { role: 'status' });
  const knobs = h('div', { className: 'field__tones' });
  const controls = h('div', { className: 'field__instrument' }, readout, knobs);
  const event = world.event;
  if (event in sundials) {
    const [clue, goal] = sundials[event as keyof typeof sundials];
    let index = phase(hour);
    function dial(step: number) {
      index = (index + step + 4) % 4;
      readout.textContent = clue + '   /   ' + hours[index];
      change(((index + 1) * 6) % 24);
    }
    dial(0);
    knobs.append(
      key('Earlier', () => dial(-1)),
      key(
        'Align',
        () => {
          if (hours[index] === goal) complete();
          else readout.textContent = 'Try a different hour. ' + clue;
        },
        'ui-btn--primary'
      ),
      key('Later', () => dial(1))
    );
    return controls;
  }
  if (event in circuits) {
    const labels = circuits[event as keyof typeof circuits];
    let power = level % 4;
    readout.textContent = 'Light all three. Each switch also flips its neighbours.';
    function display() {
      Array.from(knobs.children).forEach((el, j) => {
        const on = !!(power & (1 << j));
        el.setAttribute('aria-pressed', String(on));
        el.textContent = labels[j] + (on ? ' ◉' : ' ○');
      });
      if (power === 7) complete();
    }
    labels.forEach((name, i) =>
      knobs.append(
        key(name, () => {
          power ^= [3, 7, 6][i];
          display();
        })
      )
    );
    display();
    return controls;
  }
  const course = sequence(level);
  let next = 0;
  const notes = ['Low', 'Mid', 'High'];
  const show = () => {
    readout.textContent = 'Match the signal   ·   ' + course.map((n, i) => (i < next ? '✓' : notes[n])).join('   ');
  };
  show();
  notes.forEach((name, i) =>
    knobs.append(
      key(name, () => {
        audioManager.playDiscoveryNote(world.chord[i], 0.8);
        if (i !== course[next]) return;
        if (++next === course.length) complete();
        else show();
      })
    )
  );
  controls.append(
    key('Hear pattern', () => course.forEach((n, i) => audioManager.playDiscoveryNote(world.chord[n], 0.75, 0.52 * i)))
  );
  return controls;
}
