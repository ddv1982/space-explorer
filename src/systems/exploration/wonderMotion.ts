import { ease } from '../flight/passage';
import type { Surface } from '@/config/surfaces';
import { trails } from '@/config/trails';
import { depth, lastLight } from './forces';

// A single crossing is driven by the pilot. Motion stops with the drive
// clock, including while framing a photograph or reading the Journal.
export class WonderMotion {
  readonly centre: number;
  // Pass the same cosine profile to SurfaceRock, in road coordinates.
  readonly wave = [0, 0, 0, 0];
  response = 0;
  private load = 0;
  // Pressure accumulates on either end plate, then bleeds away over the crossing.
  compression = 0;
  balance = 0;
  chime = 0;
  private phase = 0;
  tide = 0;
  constructor(
    readonly world: Surface,
    readonly landing: number
  ) {
    const [a, b] = trails[world.event].span;
    this.centre = (a + b) / 2;
  }
  reset() {
    this.wave.fill(0);
    this.compression = this.phase = this.tide = this.response = this.load = this.balance = this.chime = 0;
  }
  height(x: number) {
    const [anchor, frequency, amplitude, base] = this.wave;
    // Fade the wave at the sampled position, independent of where the
    // pilot is. SurfaceRock uses this same smoothstep at the landing.
    return (base + amplitude * Math.cos((x - anchor) * frequency)) * ease((Math.abs(x - this.landing) - 320) / 320);
  }
  step(h: number, x: number, speed: number, coast: boolean, brake: boolean, altitude: number, hour: number, wind = 0) {
    const { event } = this.world;
    const edge = depth(this.world, x);
    if (edge <= 0) {
      if (this.compression || this.response || this.wave[1] || this.load || this.chime || this.tide || this.balance)
        this.reset();
      return;
    }
    const at = x - this.centre;
    const strength = Math.min(1, edge / 480);
    const pace = Math.min(1, Math.abs(speed) / 200);
    let target = pace;
    this.chime = Math.max(0, this.chime - h);
    switch (event) {
      case 'shoal':
        // Two low waters per day expose the old arcade below the ford.
        this.tide += (0.5 - 0.5 * Math.cos((hour * Math.PI) / 6) - this.tide) * h * 1.5;
        break;
      case 'leviathan':
        target = coast ? Math.min(1, pace * 3) : 0;
        // The adult swims ahead during thrust. Slip into its wake to
        // bring the crest under the hull, then let it pass by braking.
        this.phase += speed * h * 0.006 * (1 - this.response);
        this.wave[0] = x + Math.sin(this.phase) * 285 * (1 - this.response);
        this.wave[1] = 0.007;
        this.wave[2] = strength * (26 * Math.min(1, pace * 2) + 42 * this.response);
        break;
      case 'suns':
        // Equal waves travelling in opposite directions form a standing
        // tide. Smooth the phase when the local clock is changed manually.
        this.tide += (Math.cos(((hour - 18) * Math.PI) / 12) - this.tide) * h * 1.9;
        this.wave[0] = this.centre;
        this.wave[1] = 0.007;
        this.wave[2] = strength * 68 * this.tide;
        // For a few minutes on either side of conjunction the lake
        // holds a reflection even under thrust.
        this.balance = strength * ease((this.tide - 0.993) / 0.006);
        target = Math.max(0, -this.height(x) / 68);
        break;
      case 'beacon': {
        if (!brake) this.phase += h * speed * (coast ? 0.016 : 0.0046);
        this.wave[0] = this.centre + this.phase * 147;
        this.wave[1] = 1 / 147;
        // A shallow sand bed remains at the trough. Even on that side
        // of a moving dune the road sinks when the pilot eases off.
        this.wave[2] = strength * (35 - 30 * this.response);
        this.wave[3] = 1.8 * this.wave[2];
        // A sweep parts sand progressively even if thrust resumes immediately.
        target = coast || brake || pace < 0.05 || this.chime > 0 ? 1 : ease(wind * 1.6);
        break;
      }
      case 'clock':
        // Transfer load to the other end without moving the pilot sideways.
        this.load += (Math.min(1, Math.max(-1, at / 520)) - this.load) * h * 1.65;
        this.balance = this.load * strength;
        // A quarter turn on the central rack. Carry a stationary crawler
        // up to the train, let the ramp sink again on departure.
        this.phase += (ease((205 - Math.abs(at)) / 112) * (1 - pace) - this.phase) * h * 1.45;
        target = Math.abs(this.balance) * (1 - pace);
        if (Math.abs(Math.abs(at) - 600) < 150 && pace < 0.1) this.compression += (1 - this.compression) * h * 2;
        else this.compression *= 1 - h * 0.27;
        break;
      case 'windows':
        target = lastLight(speed);
        break;
      case 'gravity':
        // Only a coast begun in motion can hold a float. Releasing
        // Brake on either road must never unseat a parked vehicle.
        this.balance = target = coast && (pace || this.balance) ? 1 : 0;
        break;
      case 'sails':
        // Smooth a manual clock change before tipping the two outer leaves.
        this.balance += (Math.sin(((hour - 12) * Math.PI) / 12) - this.balance) * h * 2;
        target = Math.max(0, 1 - Math.abs(at) / 1120);
        break;
      case 'nursery':
      case 'migration':
        // A gliding pilot opens the formation. Parked animals settle.
        target = coast ? Math.min(1, pace * 5) : 0;
        break;
      case 'dawn':
        target = Math.min(1, 0.36 * pace + Math.max(0, altitude) / 96);
        break;
      case 'garden':
        target = Math.max(0, Math.min(1, (altitude + 28) / 95));
        break;
      case 'choir':
        target = this.chime;
        break;
      case 'embers':
        target = 1 - pace;
        break;
    }
    this.response += (target - this.response) * h * 2.6;
  }
  get hoist() {
    return ease(this.phase);
  }
}
