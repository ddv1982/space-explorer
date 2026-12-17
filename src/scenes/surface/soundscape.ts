import type { Frontier } from '@/systems/exploration/frontier';
import { audioManager } from '@/systems/AudioManager';
import { offsetTo, regionAt } from '@/systems/exploration/survey';
import type { SurveyTools } from '@/systems/exploration/surveyTools';
import type { Light } from './light';

// Keep the voices alive for one visit. Automate the filters at control rate,
// independently of the graphics tier and the user's motion preference.
export function soundscape(tools: SurveyTools, frontier: Frontier) {
  const effects = audioManager.ambience();
  if (!effects) return;
  const { bus, noise } = effects;
  const ctx = bus.context;
  const { journey } = tools;
  const { rover } = journey;
  const { world } = rover;
  const sea = world.vehicle === 'Skimming' || world.event === 'garden' || world.event === 'shoal';
  const volcano = world.event === 'embers';
  const works = world.event === 'clock' || world.event === 'sails' || world.event === 'windows';
  const sources: AudioScheduledSourceNode[] = [];
  const out = ctx.createGain();
  out.gain.value = 0;
  out.gain.setTargetAtTime(1, ctx.currentTime, 0.15);
  out.connect(bus);
  const delay = ctx.createDelay(0.4);
  const echo = ctx.createGain();
  delay.delayTime.value = 0.21;
  echo.gain.value = 0;
  delay.connect(echo).connect(out);
  function voice(hz: number, wave?: OscillatorType) {
    const source = wave ? ctx.createOscillator() : ctx.createBufferSource();
    if ('buffer' in source) {
      source.buffer = noise;
      source.loop = true;
    } else source.type = wave!;
    const filter = ctx.createBiquadFilter(),
      gain = ctx.createGain(),
      pan = ctx.createStereoPanner();
    filter.type = 'lowpass';
    filter.frequency.value = hz;
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(pan).connect(out);
    pan.connect(delay);
    source.start();
    sources.push(source);
    let silent = true;
    return (level: number, pitch: number, left = 0) => {
      if (!level && silent) return;
      silent = !level;
      const now = ctx.currentTime;
      gain.gain.setTargetAtTime(level, now, 0.09);
      pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, left)), now, 0.13);
      if ('frequency' in source) source.frequency.setTargetAtTime(pitch, now, 0.06);
      else filter.frequency.setTargetAtTime(pitch, now, 0.16);
    };
  }
  const wind = voice(400),
    local = voice(800),
    drive = voice(380, rover.spec.lift ? 'sine' : 'triangle');
  const crossing = voice(580, 'sine');
  const rumble = world.vehicle === 'Atlas';
  const base = rumble ? 33 : world.vehicle === 'Flight' ? 104 : rover.spec.lift ? 83 : 48;
  const bird = voice(2800, 'sine');
  let next = 0,
    thunder = 0;
  let ridge = Math.floor(rover.travel / 320);
  return {
    idle() {
      drive(0, 60);
      bird(0, 400);
      crossing(0, 60);
      next = 0;
      thunder = 0;
    },
    update(light: Light) {
      const now = ctx.currentTime;
      if (now < next) return;
      next = now + 0.08;
      const speed = Math.min(1, Math.abs(rover.speed) / rover.cruiseSpeed);
      const pass = light.inside || journey.onTrail;
      thunder = pass ? 0 : Math.max(light.flash, thunder * 0.92);
      const column = Math.floor(rover.travel / 320);
      if (world.event === 'choir' && column !== ridge) {
        ridge = column;
        if (!pass)
          audioManager.playDiscoveryNote(world.chord[Math.abs(column) % 3], 0.29, 0, 'sine', rover.lookAhead * 0.65);
      }
      const dx = offsetTo(rover.x, tools.sights.places[regionAt(rover.x)][0]) / 950;
      const proximity = Math.max(0, 1 - Math.abs(dx));
      const wildlife = offsetTo(rover.x, journey.habitat) / 820;
      const { kind, strength, progress } = frontier;
      const signal = kind === 'signal' || kind === 'wreck';
      const passing = kind === 'arrival';
      const level = pass ? 0 : strength;
      const note = world.chord[Math.min(2, Math.floor(progress * 3))];
      crossing(
        level * (signal ? 0.035 * Math.max(0, Math.sin(now * 9)) : 0.024),
        passing ? 145 - progress * 65 : (signal ? 330 : 82) * 2 ** (note / 12),
        1 - progress * 2
      );
      const air =
        (kind === 'front' ? 0.45 * level : 0) +
        0.15 * Math.abs(rover.current) +
        0.42 +
        0.39 * light.storm +
        0.12 * Math.sin(now * 0.55);
      echo.gain.setTargetAtTime(pass ? 0.58 : 0.035, now, 0.17);
      wind(pass ? 0.045 : 0.13 * air, 235 + 1250 * air + 440 * speed, Math.sin(now * 0.25) * 0.21);
      local(
        (0.04 + 0.17 * proximity) * (volcano ? 1 + light.surge : 1) + thunder * 0.57,
        thunder > 0.05 ? 125 + thunder * 70 : volcano ? 108 : sea ? 2300 + speed * 900 : works ? 320 : 600,
        thunder > 0.05 && light.cyclone ? light.eyeX * 2 - 1 : dx
      );
      drive(
        speed * (rumble ? 0.047 : 0.038) + rover.impact * 0.085,
        base + speed * (rover.spec.lift ? 105 : 65) + (1 - rover.grip) * 14 - rover.impact * 24
      );
      const chirp = Math.max(0, Math.sin(now * 1.14) - 0.87) * Math.max(0, Math.sin(now * 16));
      bird(
        tools.awake ? 0.24 * chirp * Math.max(0, 1 - Math.abs(wildlife)) : 0,
        (light.day > 0.4 ? 720 : 400) + world.gravity + Math.sin(now * 13) * 80,
        wildlife
      );
    },
    destroy() {
      for (const source of sources) source.stop();
      out.disconnect();
    },
  };
}
