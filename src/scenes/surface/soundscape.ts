import { audioManager } from '@/systems/AudioManager';
import { offsetTo, regionAt } from '@/systems/exploration/survey';
import type { SurveyTools } from '@/systems/exploration/surveyTools';
import type { Light } from './light';

// Keep the voices alive for one visit. Automate the filters at control rate,
// independently of the graphics tier and the user's motion preference.
export function soundscape(tools: SurveyTools) {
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
  const bird = voice(2800, 'sine');
  let next = 0;
  return {
    idle() {
      drive(0, 60);
      bird(0, 400);
      next = 0;
    },
    update(light: Light) {
      const now = ctx.currentTime;
      if (now < next) return;
      next = now + 0.08;
      const speed = Math.min(1, Math.abs(rover.speed) / rover.cruiseSpeed);
      const pass = light.inside || journey.onTrail;
      const dx = offsetTo(rover.x, tools.sights.places[regionAt(rover.x)][0]) / 950;
      const proximity = Math.max(0, 1 - Math.abs(dx));
      const wildlife = offsetTo(rover.x, journey.habitat) / 820;
      const air = 0.42 + 0.39 * light.storm + 0.12 * Math.sin(now * 0.55);
      echo.gain.setTargetAtTime(pass ? 0.58 : 0.035, now, 0.17);
      wind(pass ? 0.045 : 0.13 * air, 235 + 1250 * air + 440 * speed, Math.sin(now * 0.25) * 0.21);
      local(
        (0.04 + 0.17 * proximity) * (volcano ? 1 + light.surge : 1),
        volcano ? 108 : sea ? 2300 + speed * 900 : works ? 320 : 600,
        dx
      );
      drive(
        speed * 0.038 + rover.impact * 0.085,
        (rover.spec.lift ? 96 : 43) + speed * (rover.spec.lift ? 105 : 65) + (1 - rover.grip) * 14 - rover.impact * 24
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
