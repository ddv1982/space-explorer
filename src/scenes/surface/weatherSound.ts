import { landscapeLoop, landscapeSample } from '@/systems/audio/landscape';
import type { Light } from './light';
import { hasRain } from './climate';
import type { Surface } from '@/config/surfaces';

// Strike groups have one acoustic arrival, even when the visible bolt
// flickers several times. Scheduled sources pause on the shared audio clock.
export function weatherSound(bus: GainNode, world: Surface) {
  const ctx = bus.context;
  const rain = hasRain(world.event) ? landscapeLoop(bus, 'rain') : undefined;
  const request = new AbortController();
  const rolls = new Set<AudioBufferSourceNode>();
  let thunder: AudioBuffer | undefined,
    next = 0;
  void landscapeSample(bus, 'thunder', request.signal).then((buffer) => {
    thunder = buffer;
  });
  function shelter() {
    for (const roll of rolls) roll.stop();
    rolls.clear();
    rain?.mix(0, 800, 1);
  }
  return {
    shelter,
    update(light: Light, power: number) {
      const now = ctx.currentTime;
      rain?.mix(0.105 * power, 3200 + power * 5400, 0.84 + 0.24 * power);
      if (!thunder || now < next || light.lightning < 0.12 || rolls.size >= 2) return;
      next = now + 2.35;
      const near = Math.min(1, 0.7 * power + 0.3 * light.lightning);
      const roll = ctx.createBufferSource(),
        volume = ctx.createGain(),
        direction = ctx.createStereoPanner();
      roll.buffer = thunder;
      roll.playbackRate.value = 0.74 + 0.25 * near + Math.random() * 0.15;
      volume.gain.value = 0.085 + 0.21 * near;
      direction.pan.value = Math.max(-1, Math.min(1, light.strikeX * 2 - 1));
      roll.connect(volume).connect(direction).connect(bus);
      rolls.add(roll);
      roll.onended = () => {
        direction.disconnect();
        rolls.delete(roll);
      };
      roll.start(now + 0.22 + 1.35 * (1 - near));
    },
    destroy() {
      request.abort();
      shelter();
      rain?.stop();
    },
  };
}
