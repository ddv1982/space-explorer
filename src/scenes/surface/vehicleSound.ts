import type { Rover } from '@/systems/exploration/rover';

// The motor answers changes in load. At steady speed the contact sound
// carries the motion, leaving space for the score's sustained notes.
export function vehicleSound(rover: Rover, bus: GainNode, noise: AudioBuffer) {
  const ctx = bus.context;
  const motor = ctx.createOscillator(),
    level = ctx.createGain();
  const road = ctx.createBufferSource(),
    filter = ctx.createBiquadFilter(),
    surface = ctx.createGain();
  const { vehicle } = rover.world;
  const crawler = vehicle === 'Atlas',
    skim = vehicle === 'Skimming',
    flying = vehicle === 'Flight';
  const lift = !!rover.spec.lift;
  motor.type = lift ? 'sine' : 'triangle';
  level.gain.value = surface.gain.value = 0;
  motor.connect(level).connect(bus);
  road.buffer = noise;
  road.loop = true;
  filter.type = 'bandpass';
  filter.Q.value = 0.55;
  road.connect(filter).connect(surface).connect(bus);
  road.start(0, 0.37);
  motor.start();
  let last = 0,
    boost = false,
    load = 0,
    silent = true;
  function idle() {
    level.gain.setTargetAtTime(0, ctx.currentTime, 0.045);
    surface.gain.setTargetAtTime(0, ctx.currentTime, 0.06);
    last = load = 0;
    silent = true;
    boost = false;
  }
  return {
    idle,
    update(exposure: number) {
      const now = ctx.currentTime;
      const speed = Math.abs(rover.speed) / rover.cruiseSpeed;
      if (!speed && !rover.impact) {
        if (!silent) idle();
        return;
      }
      silent = false;
      const delta = speed - last;
      last = speed;
      load = Math.min(1, Math.max(load * 0.81, delta * 4, rover.boosting && !boost ? 1 : 0));
      boost = rover.boosting;
      const thrust = rover.coasting ? 0 : load;
      const rpm = Math.min(1, speed);
      const base = crawler ? 35 : flying ? 82 : skim ? 68 : 47;
      motor.frequency.setTargetAtTime(base + rpm * (lift ? 64 : 48) + thrust * 28 + 10 * (speed - rpm), now, 0.09);
      level.gain.setTargetAtTime(speed ? (rover.coasting ? 0.001 : 0.005) * rpm + 0.017 * thrust : 0, now, 0.095);
      const contact = !rover.airborne;
      const texture = crawler ? 135 : skim ? 1450 : flying ? 620 : 340;
      const ripple = lift ? Math.abs(rover.current) : Math.abs(rover.suspension) * 0.17;
      filter.frequency.setTargetAtTime(texture * (0.62 + speed * 0.45) + 470 * thrust, now, 0.11);
      road.playbackRate.setTargetAtTime(0.68 + 0.36 * speed, now, 0.14);
      surface.gain.setTargetAtTime(
        (contact ? speed * (0.043 + 0.016 * ripple) * (lift ? exposure : 1) + 0.055 * Math.max(0, -delta) : 0) +
          0.125 * rover.impact,
        now,
        0.075
      );
    },
    destroy() {
      motor.stop();
      road.stop();
      level.disconnect();
      surface.disconnect();
    },
  };
}
