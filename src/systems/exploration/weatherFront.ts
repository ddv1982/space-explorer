import type { Surface } from '@/config/surfaces';
import type { forecast } from '../weather/forecast';
import { beyondFalls } from './forces';
import { ease } from '../flight/passage';

// One sample per simulation tick. The local wind is independent of particle
// quality and camera motion. Repainting a paused scene never advances it.
export class WeatherFront {
  private calm = 0;
  private time = 0;
  private clearing = 0;
  storm = 0;
  lightning = 0;
  rainbow = 0;
  shelter = 0;
  wind = 0;
  wetness = 0;
  constructor(
    readonly world: Surface,
    readonly model: ReturnType<typeof forecast>
  ) {}
  // The station marker describes the front, even while the rover is sheltered.
  get regional() {
    return this.model.activity * this.calm;
  }
  step(dt: number, x: number, station: boolean, repaired: boolean, approaching: number) {
    const t = (this.time += dt);
    const front = x + Math.sin(t * 0.072) * 680;
    const band = ease((front - 4200) / 2000) * ease((11500 - front) / 2000);
    const squall = ease((Math.cos(t * 0.108 - (x * Math.PI) / 5120 + this.world.gravity) - 0.53) / 0.47);
    const target = station ? 0.42 : repaired ? 0.68 : 1;
    this.calm = this.calm ? target + (this.calm - target) * Math.exp(-dt * 0.5) : target;
    this.shelter = this.world.event === 'shoal' ? ease(0.5 + beyondFalls(x) / 340) : 0;
    const power = Math.max(approaching * 0.92, band * this.model.activity, 0.54 * squall) * this.calm;
    this.storm = power * (1 - this.shelter);
    // Let spray linger behind the front. Gusts cross the road with the
    // same phase at the date line and lose their force inside the falls.
    const targetWind = Math.sin(t * 0.39 + this.world.gravity - (x * Math.PI) / 5120);
    this.wind = targetWind * (0.18 + 0.82 * this.storm) * (1 - this.shelter);
    const rain = Math.min(1, this.storm * 1.65);
    this.wetness += (rain - this.wetness) * (1 - Math.exp(-dt * (rain > this.wetness ? 0.72 : 0.075)));
    this.clearing = Math.max(this.clearing - dt * 0.043, power);
    this.rainbow = (this.clearing - power) * (1 - this.shelter);
    this.lightning =
      this.storm * Math.max(this.model.echo * band, approaching * Math.max(0, Math.sin(t * 2.7)) ** 14 * 0.6);
  }
}
