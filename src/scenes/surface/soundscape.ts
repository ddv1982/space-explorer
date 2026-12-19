import { beyondFalls, valleyPosition } from '@/systems/exploration/forces';
import { landscapeLoop } from '@/systems/audio/landscape';
import { vehicleSound } from './vehicleSound';
import { weatherSound } from './weatherSound';
import type { Frontier } from '@/systems/exploration/frontier';
import { audioManager } from '@/systems/AudioManager';
import { offsetTo, regionAt } from '@/systems/exploration/survey';
import type { SurveyTools } from '@/systems/exploration/surveyTools';
import type { Light } from './light';

// Keep the voices alive for one visit. Automate the filters at control rate,
// independently of the graphics tier and the user's motion preference.
export function soundscape(tools: SurveyTools, frontier: Frontier, ports: number) {
  const effects = audioManager.ambience();
  if (!effects) return;
  const { environment: bus, engines, noise } = effects;
  const ctx = bus.context;
  const { journey } = tools;
  const { rover } = journey;
  const { world } = rover;
  const motor = vehicleSound(rover, engines, noise);
  const weather = weatherSound(bus, world);
  const place = landscapeLoop(bus, world.event);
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
  function voice(hz: number, wave?: OscillatorType, rate = 1) {
    const source = wave ? ctx.createOscillator() : ctx.createBufferSource();
    if ('buffer' in source) {
      source.buffer = noise;
      source.loop = true;
      source.playbackRate.value = rate;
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
  const wind = voice(400, undefined, 0.66),
    local = voice(800);
  const crossing = voice(580, 'sine');
  const bird = voice(2800, 'sine');
  let next = 0,
    sheltered = false;
  let ridge = Math.floor(rover.travel / 320);
  let landing = 0;
  const falls = world.event === 'shoal';
  let ringAt = 0;
  const choir = world.event === 'choir';
  return {
    idle() {
      motor.idle();
      weather.shelter();
      bird(0, 400);
      crossing(0, 60);
      next = 0;
      wind(0.018, 420);
      local(0, 400);
      place.mix(0.053, 1200, 1);
    },
    update(light: Light) {
      const now = ctx.currentTime;
      if (now < next) return;
      next = now + 0.08;
      const speed = Math.min(1, Math.abs(rover.speed) / rover.cruiseSpeed);
      const valley = falls && journey.inWonder;
      const edge = valley ? beyondFalls(rover.x) : -710;
      const rush = Math.max(0, 1 - Math.abs(edge) / 410);
      const enclosed = rover.inverted || (journey.inWonder && journey.plan.path === 'cave' && (!falls || edge > 0));
      if (enclosed && !sheltered) weather.shelter();
      sheltered = enclosed;
      motor.update();
      const column = valley
        ? Math.floor(valleyPosition(rover.x) * 3 + 0.5)
        : world.event === 'dawn'
          ? Math.floor(((rover.x - journey.plan.span[0]) * (ports + 1)) / (journey.plan.span[1] - journey.plan.span[0]))
          : Math.floor(rover.travel / 320);
      // A landing rings once, including after a long, low-gravity arc.
      const struck = choir && rover.wonder.chime > landing;
      landing = rover.wonder.chime;
      if (struck || (column !== ridge && ((choir && !enclosed) || (world.event === 'dawn' && journey.inWonder)))) {
        const tone = world.chord[Math.abs(column) % 3];
        audioManager.playDiscoveryNote(tone, struck ? 0.37 : 0.22, 0, 'sine', rover.lookAhead * 0.65);
        if (struck) audioManager.playDiscoveryNote(tone + 12, 0.12, 0.48, 'sine', -rover.lookAhead * 0.65);
      }
      // Landmarks sound on a crossing, never on a stationary timer.
      if (valley && ridge !== column && speed && now >= ringAt && Math.abs(column) <= 4) {
        ringAt = now + 0.55;
        audioManager.playDiscoveryNote(world.chord[Math.abs(column) % 3], 0.19, 0, 'sine', -0.55 * rover.direction);
      }
      ridge = column;
      const region = regionAt(rover.x);
      const dx = offsetTo(rover.x, tools.sights.places[region][0]) / 950;
      const proximity = Math.max(0, 1 - Math.abs(dx));
      const wildlife = offsetTo(rover.x, journey.habitat) / 820;
      const { kind, strength, progress } = frontier;
      const signal = kind === 'signal' || kind === 'wreck';
      const passing = kind === 'arrival';
      const level = enclosed ? 0 : strength;
      const note = world.chord[Math.min(2, Math.floor(progress * 3))];
      crossing(
        level * (signal ? 0.018 * Math.max(0, Math.sin(now * 9)) : 0.011),
        passing ? 145 - progress * 65 : (signal ? 330 : 82) * 2 ** (note / 12),
        1 - progress * 2
      );
      const eye = Math.max(0, 1 - Math.abs(light.eyeX - 0.5) * 5) * light.cyclone;
      const storm = light.storm * (1 - 0.69 * eye);
      const gust = Math.sin(now * 0.55) + 0.45 * Math.sin(now * 1.17);
      const pan = light.cyclone ? Math.sin(light.turn * 2.4) * 0.68 : Math.sin(now * 0.25) * 0.37;
      if (!enclosed) weather.update(light, storm);
      const air = 0.32 + 0.69 * storm + 0.09 * gust;
      echo.gain.setTargetAtTime(enclosed ? 0.43 : 0.026, now, 0.17);
      wind(enclosed ? 0.019 : 0.069 * air + (rover.airborne ? 0.021 * speed : 0), 235 + 1250 * air + 310 * speed, pan);
      const surge = volcano ? light.surge : sea ? light.swell : 0;
      // The coast opens out, the weather corridor exposes higher frequencies
      // and the outpost sounds more distant. Glide across region boundaries.
      place.mix(
        enclosed ? 0.05 : (0.074 + 0.053 * proximity + 0.024 * surge) * (1 - 0.28 * storm),
        enclosed ? 690 : 1350 + light.day * 2600 + (region === 1 ? 3900 : region === 0 ? 1700 : 0),
        0.88 + 0.06 * region + 0.05 * light.day + 0.04 * surge
      );
      local(
        0.043 * light.breach + 0.135 * rush + (enclosed ? 0 : 0.012 + 0.05 * proximity + 0.043 * storm),
        volcano ? 125 : sea ? 1850 + 530 * speed : works ? 320 : 600 + storm * 1050,
        rush ? (-Math.sign(valleyPosition(rover.x)) * edge) / 410 : dx
      );
      const chirp = Math.max(0, Math.sin(now * 1.14) - 0.87) * Math.max(0, Math.sin(now * 16));
      bird(
        light.breach ? 0.014 * light.breach : tools.awake ? 0.092 * chirp * Math.max(0, 1 - Math.abs(wildlife)) : 0,
        light.breach
          ? 115 + light.breach * 37
          : (light.day > 0.4 ? 720 : 400) + world.gravity + Math.sin(now * 13) * 80,
        light.breach ? -0.5 : wildlife
      );
    },
    destroy() {
      motor.destroy();
      weather.destroy();
      place.stop();
      for (const source of sources) source.stop();
      out.disconnect();
    },
  };
}
