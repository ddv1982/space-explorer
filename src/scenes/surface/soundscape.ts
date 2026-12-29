import { beyondFalls, gravityAt, valleyPosition } from '@/systems/exploration/forces';
import { canyon, channel } from '@/systems/exploration/geography/embers';
import { crystalRise } from '@/systems/exploration/geography/choir';
import { landscapeLoop } from '@/systems/audio/landscape';
import { vehicleSound } from './vehicleSound';
import type { Guest, Wonder } from './wonders/wonder';
import { weatherSound } from './weatherSound';
import type { Frontier } from '@/systems/exploration/frontier';
import { audioManager } from '@/systems/AudioManager';
import { offsetTo, regionAt } from '@/systems/exploration/survey';
import type { SurveyTools } from '@/systems/exploration/surveyTools';
import type { Light } from './light';
import type { notices } from './notices';

// Keep the voices alive for one visit. Automate the filters at control rate,
// independently of the graphics tier and the user's motion preference.
export function soundscape(
  tools: SurveyTools,
  frontier: Frontier,
  ports: number,
  messages: Pick<ReturnType<typeof notices>, 'onAir'>,
  guest?: Guest
) {
  const effects = audioManager.ambience();
  if (!effects) return;
  const { environment: bus, engines, noise } = effects;
  const ctx = bus.context;
  const { journey } = tools;
  const { rover } = journey;
  const { world, wonder } = rover;
  const { event, chord } = world;
  const beat = journey.plan.signal?.beat;
  const falls = event === 'shoal';
  const dawn = event === 'dawn';
  const garden = event === 'garden';
  const beacon = event === 'beacon';
  const motor = vehicleSound(rover, engines, noise);
  const weather = weatherSound(bus, world);
  const place = landscapeLoop(bus, event);
  const skim = world.vehicle === 'Skimming';
  const sea = skim || garden || falls;
  const volcano = event === 'embers';
  const sail = event === 'sails';
  const works = event === 'clock' || sail || event === 'windows';
  const sources: AudioScheduledSourceNode[] = [];
  const out = ctx.createGain();
  out.gain.value = 0;
  out.gain.setTargetAtTime(1, ctx.currentTime, 0.15);
  out.connect(bus);
  const delay = ctx.createDelay(0.4);
  const echo = ctx.createGain();
  delay.delayTime.value = volcano ? 0.052 : 0.21;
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
  const roar = volcano && voice(130, undefined, 0.42);
  const crossing = voice(580, 'sine');
  const bird = voice(2800, 'sine');
  let being: ReturnType<Wonder['song']> | undefined;
  let next = 0,
    sheltered = false;
  let ringAt = 0,
    bell = 0;
  const choir = event === 'choir';
  return {
    idle() {
      motor.idle();
      weather.shelter();
      bird(0, 400);
      being?.idle();
      crossing(0, 60);
      next = 0;
      bell = beat?.length ?? 0;
      wind(0.018, 420);
      local(0, 400);
      if (roar) roar(0, 130);
      place.mix(0.053, 1200, 1);
    },
    update(light: Light) {
      const now = ctx.currentTime;
      if (now < next) return;
      next = now + 0.08;
      const speed = Math.min(1, Math.abs(rover.speed) / rover.cruiseSpeed);
      const { inWonder, atLamp, lampMs, reply } = journey;
      const { response, balance, compression } = wonder;
      const edge = falls && inWonder ? beyondFalls(rover.x) : -710;
      const rush = Math.max(0, 1 - Math.abs(edge) / 410);
      const wall = volcano ? canyon(rover.x) : 0;
      const enclosed =
        rover.inverted ||
        wall > 0.8 ||
        (!volcano &&
          inWonder &&
          (falls
            ? edge > 0
            : beacon
              ? atLamp || response > 0.55
              : garden
                ? journey.stepsDone > 0 && response < 0.24
                : journey.plan.path === 'cave'));
      if (enclosed && !sheltered) weather.shelter();
      sheltered = enclosed;
      // Play one phrase per stop. Never queue a note beyond the next
      // control tick, so dialogue or leaving the lamp can cancel the rest.
      if (!atLamp) bell = ringAt = 0;
      else if (beat) {
        if (messages.onAir || journey.riding) bell = beat.length;
        if (bell < beat.length && lampMs >= ringAt + 120) {
          if (lampMs < ringAt + beat[bell]) audioManager.playDiscoveryNote(chord[bell / 2], bell ? 0.18 : 0.28);
          ringAt += beat[bell] + beat[bell + 1];
          bell += 2;
        }
      }
      if (guest?.current) being ??= guest.current.living.song(voice, chord, guest.current.visitor);
      being?.update(light, now);
      const region = regionAt(rover.x);
      const dx = offsetTo(rover.x, tools.sights.places[region][0]) / 950;
      const proximity = Math.max(0, 1 - Math.abs(dx));
      const wildlife = offsetTo(rover.x, journey.habitat) / 820;
      const { kind, strength, progress } = frontier;
      const signal = kind === 'signal' || kind === 'wreck';
      const passing = kind === 'arrival';
      const level = enclosed ? 0 : strength;
      const note = chord[Math.min(2, Math.floor(progress * 3))];
      // Reuse the encounter oscillator while the channel is free. The
      // swell follows the calf, mirror reflection or chain of port lights.
      const duration = dawn ? 0.72 + 0.34 * ports : sail || event === 'leviathan' ? 1.44 : 0;
      const phase = duration && reply / duration;
      const swell = phase > 0 && phase < 1 ? Math.sin(phase * Math.PI) : 0;
      if (choir && inWonder && !messages.onAir && !journey.riding) {
        const height = Math.max(crystalRise(journey, 0), crystalRise(journey, 1), crystalRise(journey, 2));
        crossing(height * 0.00005, 165 + height);
      } else if (swell && !kind && !messages.onAir && !journey.riding)
        crossing(0.009 * swell, 220 * 2 ** (chord[sail ? 1 : 0] / 12), phase * 1.6 - 0.8);
      else
        crossing(
          level * (signal ? 0.018 * Math.max(0, Math.sin(now * 9)) : 0.011),
          passing ? 145 - progress * 65 : (signal ? 330 : 82) * 2 ** (note / 12),
          1 - progress * 2
        );
      // Reduce wind, rain and spray together while the local recording
      // stays audible. Brake and impact levels stay independent.
      let lee = 0;
      if (sail || dawn) lee = swell;
      else if (event === 'gravity') lee = Math.min(1, Math.max(rover.turn, 0.5 - gravityAt(rover.x)));
      else if (event === 'migration') lee = response * (1 - journey.fall);
      else if (works || skim) lee = Math.max(response, compression, swell);
      const airScale = (1 - 0.68 * journey.inside * lee - 0.76 * wall) * (1 - 0.72 * light.aura.hush);
      motor.update(airScale);
      const eye = Math.max(0, 1 - Math.abs(light.eyeX - 0.5) * 5) * light.cyclone;
      const storm = light.storm * (1 - 0.69 * eye) * airScale;
      const gust = Math.sin(now * 0.55) + 0.45 * Math.sin(now * 1.17);
      const pan = light.cyclone ? Math.sin(light.turn * 2.4) * 0.68 : light.wind * 0.58;
      if (!enclosed) weather.update(light, storm);
      const air = (0.32 + 0.09 * gust) * airScale + 0.69 * storm;
      echo.gain.setTargetAtTime(volcano ? 0.026 + 0.56 * wall : enclosed ? 0.43 : 0.026, now, 0.17);
      // Air and lava part in stereo as the same 205-unit pass opens on
      // either approach. Keep the glass hiss separate so braking cools it.
      const valley = volcano ? journey.inside * (1 - wall) : 0;
      const heat = volcano ? channel(rover.x) : 0;
      if (roar) roar(valley * (0.117 + 0.037 * heat), 126 + 42 * heat, -0.57 * valley);
      const hush = enclosed && (falls || beacon || garden);
      wind(
        enclosed && !volcano
          ? hush
            ? 0.009
            : 0.019
          : 0.069 * air + (rover.airborne ? 0.021 * speed : 0) + 0.015 * valley,
        hush ? 230 : 235 + 1250 * air + 310 * speed + 860 * heat,
        pan + 0.55 * valley
      );
      const surge = volcano ? light.surge : sea ? light.swell : 0;
      // The coast opens out, the weather corridor exposes higher frequencies
      // and the outpost sounds more distant. Glide across region boundaries.
      place.mix(
        enclosed ? 0.05 : (0.074 + 0.053 * proximity + 0.024 * surge) * (1 - 0.28 * storm),
        enclosed ? 690 : 1350 + light.day * 2600 + (region === 1 ? 3900 : region === 0 ? 1700 : 0),
        0.88 + 0.06 * region + 0.05 * light.day + 0.04 * surge
      );
      local(
        0.043 * light.breach +
          0.135 * rush +
          (enclosed || (volcano && inWonder)
            ? volcano
              ? 0.065 * speed * (1 - response)
              : choir
                ? 0.05 * wonder.chime
                : 0
            : (0.012 + 0.05 * proximity + 0.043 * storm) * airScale + 0.05 * Math.abs(balance)),
        volcano ? 125 + 450 * speed : sea ? 1850 + 530 * speed : works ? 320 : 600 + storm * 1050,
        rush ? (-Math.sign(valleyPosition(rover.x)) * edge) / 410 : balance || dx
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
