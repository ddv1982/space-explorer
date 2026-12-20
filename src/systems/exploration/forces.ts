import { thermal } from './geography/embers';
import { ease } from '../flight/passage';
import { trails } from '@/config/trails';
import type { Surface } from '@/config/surfaces';

// Signed distance inside a phenomenon. The same ramp works on either approach.
export function depth(world: Surface, x: number) {
  const [a, b] = trails[world.event].span;
  return Math.min(x - a, b - x);
}

// The first wonder cue sits in the spray, on either approach. Positive
// distances lie inside the valley. Keep this independent of quest progress.
export function valleyPosition(x: number) {
  const { span, steps } = trails.shoal;
  return (x - (span[0] + span[1]) / 2) / -steps[0][0];
}
export function beyondFalls(x: number) {
  return (1 - Math.abs(valleyPosition(x))) * -trails.shoal.steps[0][0];
}

// The bridge contact region includes both axles. Ease the camera's terrain
// look-ahead to zero before entering that region or the inverted road.
export const axleMargin = 64;
export function anticipation(world: Surface, x: number) {
  const path = trails[world.event].path;
  if (path !== 'bridge' && path !== 'inversion') return 1;
  return ease((-depth(world, x) - (path === 'bridge' ? axleMargin : 0)) / 230);
}

export const vault = 340;

// The same speed band opens the last shaft of light and lightens the buggy.
export const lastLight = (speed: number) => Math.min(1, Math.max(0, (73 - Math.abs(Math.abs(speed) - 158)) / 56));

// Positive pulls down. A neutral belt separates the two fields. Stronger
// attraction on the outside catches a boosted return before the roof ends.
export function gravityAt(x: number) {
  const [a, b] = trails.gravity.span;
  const edge = Math.min(x - a, b - x);
  if (edge < 0) return 1;
  if (edge < 490) return Math.min(2.6, 1 + edge / 90, (490 - edge) / 55);
  return -Math.min(1.65, Math.max(0, (edge - 540) / 80));
}

// The support and the field can disagree during a crossing. Use the actual
// axle height for the turn so braking never freezes a vehicle in the air.
export function roll(height: number, inverted: boolean, road: number) {
  const lip = Math.max(60, road + 18);
  const turn = ease((height - lip) / (vault - 2 * lip));
  return inverted ? 1 - turn : turn;
}

// Sample on the physics clock. Wind alters the powered speed; currents
// carry existing momentum. Neither can start a parked vehicle or fight Brake.
export class LocalForces {
  flow = 0;
  lift = 0;
  drag = 1;
  weight = 1;
  sample(
    world: Surface,
    x: number,
    hour: number,
    weather: number,
    coasting: boolean,
    speed: number,
    brake = false,
    clearance = 0,
    vertical = 0,
    tide = 0
  ) {
    const event = world.event;
    const strength = Math.min(1, Math.max(0, depth(world, x) / 480));
    const wave = Math.sin((x * Math.PI) / 512 + world.gravity);
    const noon = event === 'suns' || event === 'sails' || event === 'dawn' ? Math.cos(((hour - 12) * Math.PI) / 12) : 0;
    const moving = Math.min(1, Math.abs(speed) / 95);
    this.weight = 1;
    this.flow = 0;
    this.drag = 1;
    this.lift = 0;
    switch (event) {
      case 'shoal':
        // The shallows slow the tyres without overriding braking or steering.
        this.drag = 1 + strength * (0.12 + 0.6 * tide);
        this.flow = -Math.sign(speed) * moving * Math.max(0, 1 - Math.abs(beyondFalls(x)) / 390);
        break;
      case 'leviathan':
        this.drag = 0.54 - 0.34 * strength;
        this.flow = wave * (0.5 + 0.45 * weather);
        break;
      case 'embers':
        // Upward gas above the hot fissures lifts moving tracks only.
        thermal(this, x, speed, coasting, brake, clearance, vertical);
        break;
      case 'clock':
        this.weight = 1 + strength * 0.5;
        break;
      case 'nursery':
        this.flow = wave * 0.64;
        this.drag = 1 - strength * 0.69;
        // Releasing thrust lets the ray's swell carry the skimmer.
        this.lift = moving * strength * wave * (coasting ? 24 : 10);
        if (coasting) this.lift += moving * strength * 24 * Math.max(0, Math.cos((hour * Math.PI) / 12));
        break;
      case 'beacon':
        this.flow = (0.45 + weather) * wave;
        this.drag = 1 - 0.45 * Math.max(0, this.flow * Math.sign(speed));
        break;
      case 'choir':
        this.weight = 0.73 + 0.18 * wave;
        // A fast pass over a resonator plucks the wheels off the ridge.
        if (!brake && strength && Math.abs(speed) > 185) {
          for (const [offset] of trails.choir.steps) {
            const dx = x - (trails.choir.span[0] + trails.choir.span[1]) / 2 - offset;
            this.weight -= 2.8 * ease((85 - Math.abs(dx)) / 65) * ease((18 - clearance) / 16);
          }
        }
        break;
      case 'windows':
        // In the last shaft of light the suspension unloads. A damped
        // pocket holds the wheels just clear of the street at cruise.
        this.weight = 1 - strength * (0.32 + lastLight(speed) * (0.99 - 0.013 * clearance - 0.009 * vertical));
        if (!brake) this.weight -= strength * lastLight(speed) * 0.46 * ease(1 - Math.abs(hour - 18) / 2);
        break;
      case 'sails':
        this.weight = 1 + strength * 2;
        this.flow = strength * Math.sign(speed) * Math.max(0, noon);
        break;
      case 'garden':
        this.lift =
          48 * Math.max(0, wave) ** 3 +
          strength * 122 * Math.sin((x - (trails.garden.span[0] + trails.garden.span[1]) / 2) / 245) ** 4;
        break;
      case 'suns':
        this.flow = wave * 0.32 + noon * 0.83;
        this.drag = 1 - 0.68 * Math.max(0, Math.sign(speed) * noon);
        this.lift = 7 * noon;
        break;
      case 'migration':
        this.drag = 1 - 0.86 * strength;
        this.lift = coasting ? strength * moving * (41 + 15 * wave) : 0;
        break;
      case 'dawn':
        this.flow = wave * 0.62 + noon * 0.45;
        this.lift = Math.max(0, wave) * (32 + strength * 22);
        this.lift += strength * 56 * ease(1 - Math.abs(hour - 6) / 2);
        this.drag = 1 - 0.68 * strength;
    }
  }
}
