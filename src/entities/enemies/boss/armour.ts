/** Module offsets are measured in the original 88 × 56 hull. Each wing has its own damage budget. */
export class BossArmour {
  private drive = 0;
  private battery = 0;
  private limit = 1;
  reset(maxHp: number) {
    this.limit = Math.ceil(maxHp * 0.115);
    this.drive = this.battery = 0;
  }
  get driveDamage() {
    return this.drive / this.limit;
  }
  get batteryDamage() {
    return this.battery / this.limit;
  }

  /** Return damage transferred to the hull. A spent socket transfers half and a bare core 150%. */
  hit(amount: number, offset: number) {
    if (Math.abs(offset) <= 10) return this.drive >= this.limit && this.battery >= this.limit ? amount * 1.5 : amount;
    const wing = offset < 0 ? 'drive' : 'battery';
    if (this[wing] >= this.limit) return amount * 0.5;
    this[wing] += amount;
    return amount;
  }
}
