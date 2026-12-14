/** One charge per sector. Count only live simulation time and never bank kills during a burst. */
export class SignatureMeter {
  charge = 1;
  remaining = 0;
  efficiency = 1;
  gain(amount: number) {
    if (this.remaining <= 0) this.charge = Math.min(1, this.charge + amount * this.efficiency);
  }
  trigger(duration: number) {
    if (this.charge < 1) return false;
    this.charge = 0;
    this.remaining = duration;
    return true;
  }
  advance(dt: number) {
    if (this.remaining > 0) this.remaining = Math.max(0, this.remaining - dt);
    else this.gain(dt / 44000);
  }
}
