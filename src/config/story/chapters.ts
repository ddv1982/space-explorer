import { createStoredPreference } from '../storedPreference';

export const radioSetting = createStoredPreference<'full' | 'text' | 'off'>('space-explorer.radio.v1', (value) =>
  value === 'text' || value === 'off' ? value : 'full'
);
export const voices = {
  echo: { name: 'ECHO', channel: 'Flight computer', colour: '#74eaff', notes: [0, 7, 14] },
  elara: { name: 'Elara', channel: 'Kestrel · archive', colour: '#8affcc', notes: [-5, 2, 4, 0] },
  veyra: { name: 'Veyra', channel: 'Fleet command', colour: '#ffd393', notes: [-10, -3, 2] },
  architect: { name: 'Architect', channel: 'Deep carrier', colour: '#d9b8ff', notes: [-24, -12, -5, -10] },
} as const;
export type Voice = keyof typeof voices;
export type Line = readonly [Voice, string];
type Feature = 'drifter' | 'contact' | 'city' | 'veil' | 'rescue' | 'cradle';
interface Chapter {
  call: Line;
  reprise: Line;
  film?: { title: string; feature: Feature; seconds: number; lines: readonly Line[] };
}
export const chapters: readonly Chapter[] = [
  {
    call: ['echo', 'A weather report from Kestrel. Dated tomorrow.'],
    reprise: ['elara', 'You came back. Listen to the pauses this time.'],
  },
  {
    call: ['echo', 'That hurricane has held its position for 312 years.'],
    reprise: ['echo', 'Under the eye, a transmitter. Its serial number is mine.'],
    film: {
      title: 'The impossible transmission',
      feature: 'drifter',
      seconds: 25,
      lines: [
        ['echo', 'The eye is holding still while the whole ocean turns.'],
        ['echo', 'Three flashes. A pause. Three more.'],
        ['elara', 'If you hear this, put your hand on the glass.'],
        ['elara', 'That low note? Those are the engines of my ship.'],
        ['echo', 'The last flash arrived six days before she spoke.'],
      ],
    },
  },
  {
    call: ['elara', 'We sheltered in the caldera. The ash is warm inside the ship.'],
    reprise: ['echo', 'A second set of footprints leads back to your landing site.'],
  },
  {
    call: ['veyra', 'Turn back. My transports have children aboard.'],
    reprise: ['veyra', 'You know my signal. Who gave it to you?'],
    film: {
      title: 'The blockade',
      feature: 'contact',
      seconds: 20,
      lines: [
        ['veyra', 'You opened a channel and every clock on the station stopped.'],
        ['echo', 'Commander Veyra. She led the search for Kestrel.'],
        ['veyra', 'I heard my daughter say goodnight on that channel. She was right beside me.'],
        ['veyra', 'Keep my transports alive. Then we talk.'],
      ],
    },
  },
  {
    call: ['echo', 'A fold opens beyond the reef. We can take a closer look.'],
    reprise: ['elara', 'The light in that fold is a sun on the other side.'],
  },
  {
    call: ['veyra', 'Count the escape pods. Every last one launched.'],
    reprise: ['echo', 'The fleet went willingly. Their orders are signed by Elara.'],
  },
  {
    call: ['echo', 'The lights are answering our engines. Same three notes.'],
    reprise: ['elara', 'ECHO used to hum that tune when the children could not sleep.'],
    film: {
      title: 'A map made of sound',
      feature: 'city',
      seconds: 35,
      lines: [
        ['echo', 'I plotted the time between flashes. Look at the gaps.'],
        ['elara', 'The first gate was a lighthouse. Someone built a second one to answer it.'],
        ['echo', 'Fourteen worlds. Fourteen lights in a single circuit.'],
        ['veyra', 'I followed the song into the eclipse. There are people down there.'],
        ['elara', 'When the sun goes out, count the windows.'],
        ['echo', 'I remember building this map. I was aboard Kestrel.'],
      ],
    },
  },
  {
    call: ['echo', 'Those lights below the shadow are windows.'],
    reprise: ['veyra', 'The windows go dark in the order we lost our ships.'],
  },
  {
    call: ['veyra', 'The foundries are making sails. An entire city is about to leave.'],
    reprise: ['elara', 'One sail for each family. Look for the smallest one.'],
  },
  {
    call: ['elara', 'Stop transmitting. I can hear you twice.'],
    reprise: ['echo', 'The older copy of your signal is now leading us.'],
    film: {
      title: 'The far side of the Veil',
      feature: 'veil',
      seconds: 40,
      lines: [
        ['echo', 'I have a recording of this approach.'],
        ['veyra', 'Play it.'],
        ['elara', 'Control, we are receiving a signal. It is coming from us.'],
        ['echo', 'In six days the star behind the gate will collapse.'],
        ['echo', 'The gate sends light six days back. Every world gets a warning.'],
        ['elara', 'I stayed behind to keep the warning alive.'],
        ['veyra', 'Then we have six days to get you out.'],
      ],
    },
  },
  {
    call: ['elara', 'The fracture follows the old evacuation tunnels.'],
    reprise: ['architect', 'I have held this door for nine thousand mornings.'],
  },
  {
    call: ['echo', 'Two heat signatures. One of them is Kestrel, six days ago.'],
    reprise: ['elara', 'The other ship is carrying your last reply.'],
    film: {
      title: 'Two captains',
      feature: 'rescue',
      seconds: 45,
      lines: [
        ['veyra', 'There. Between the two suns.'],
        ['elara', 'We can see you. The children have drawn your ship on every window.'],
        ['echo', 'Captain Elara. Why am I on both ships?'],
        ['elara', 'I sent a copy of you through the storm. You were small enough to fit between the flashes.'],
        ['echo', 'What did you ask me to do?'],
        ['elara', 'Find someone who would come all this way for strangers.'],
        ['veyra', 'I think you found them.'],
      ],
    },
  },
  {
    call: ['elara', 'Cut the clamps. The young can carry a signal through the fold.'],
    reprise: ['architect', 'A machine keeps the gate open. A family could do it together.'],
    film: {
      title: 'The keeper',
      feature: 'cradle',
      seconds: 35,
      lines: [
        ['architect', 'I am the last keeper. My star is almost gone.'],
        ['echo', 'Kestrel is below the solar sails. The keeper is shielding her.'],
        ['architect', 'Break the shell. Let the ships go.'],
        ['veyra', 'We can cut the link once the convoy is through.'],
        ['elara', 'Or someone could stay here and tend the light.'],
        ['echo', 'The rays carried my signal once. Could they carry it again?'],
        ['architect', 'A fleet. A family. A path through the fold.'],
      ],
    },
  },
  {
    call: ['elara', 'One last flight. We are right behind you.'],
    reprise: ['echo', 'This time, let us send the signal in both directions.'],
  },
];
export const opening: readonly Line[] = [
  ['elara', 'Control, this is Kestrel. We have a weather alert.'],
  ['elara', 'It has my name on it. My voice.'],
  ['echo', 'The carrier is moving through the cloud layer.'],
  ['elara', 'I can see the storm opening. There are ships inside.'],
  ['elara', 'If you hear this, follow the light.'],
  ['echo', 'Kestrel vanished six days ago. Her last message reached us this morning.'],
  ['echo', 'She will send it tomorrow.'],
];
