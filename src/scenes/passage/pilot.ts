import { combatWidth } from '@/utils/flightFrame';
import type Phaser from 'phaser';
import { FLIGHT_CONFIG } from '@/config/flightConfig';
import { bindFlightKeys } from '@/systems/InputManager';
import { keyboardCoastDrag, stepFlight } from '@/systems/flight/flightModel';
import { beginDrag, dragTarget, dragDesiredVelocity, type DragState } from '@/systems/input/relativeDrag';

export function createPilot(scene: Phaser.Scene) {
  const keys = bindFlightKeys(scene);
  let u = 0.5,
    v = 0.66;
  let flight = { vx: 0, vy: 0, bank: 0 };
  let drag: DragState | undefined;
  let coast = FLIGHT_CONFIG.drag;
  function move(delta: number) {
    const w = combatWidth(scene.scale),
      h = scene.scale.height;
    const px = u * w,
      py = v * h;
    const x = Number(keys.isRight()) - Number(keys.isLeft()),
      y = Number(keys.isDown()) - Number(keys.isUp());
    const pointer = scene.input.activePointer;
    const speed = Math.min(560, Math.min(w, h) * 0.8);
    const bounds = { left: w * 0.09, right: w * 0.91, top: h * 0.22, bottom: h * 0.75 };
    const steering = x !== 0 || y !== 0;
    const scale = speed / Math.max(1, Math.hypot(x, y));
    let vx = x * scale,
      vy = y * scale;
    if (!steering && pointer.isDown) {
      drag ??= beginDrag(pointer.downX, pointer.downY, px, py);
      const target = dragTarget(drag, pointer.x, pointer.y, bounds);
      ({ vx, vy } = dragDesiredVelocity(px, py, target.x, target.y, speed));
      coast = FLIGHT_CONFIG.drag;
    } else drag = undefined;
    flight = stepFlight(flight, vx, vy, delta, FLIGHT_CONFIG, coast);
    if (steering) coast = keyboardCoastDrag(Math.hypot(flight.vx, flight.vy), FLIGHT_CONFIG.drag);
    const nextX = px + (flight.vx * delta) / 1000,
      nextY = py + (flight.vy * delta) / 1000;
    u = Math.max(0.09, Math.min(0.91, nextX / w));
    v = Math.max(0.22, Math.min(0.75, nextY / h));
    if (nextX < bounds.left || nextX > bounds.right) flight.vx = 0;
    if (nextY < bounds.top || nextY > bounds.bottom) flight.vy = 0;
  }
  return {
    move,
    get x() {
      return u;
    },
    get y() {
      return v;
    },
    get roll() {
      return flight.bank;
    },
  };
}
