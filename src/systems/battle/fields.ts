import type { Bullet } from '@/entities/Bullet';
import type { EnemyBullet } from '@/entities/EnemyBullet';
type Shot = Bullet | EnemyBullet;
interface Point {
  x: number;
  y: number;
}
export function near(a: Point, b: Point, r: number) {
  return (a.x - b.x) ** 2 + (a.y - b.y) ** 2 < r * r;
}

export function clearShots(shots: readonly Shot[], center: Point, r: number) {
  let absorbed = 0;
  for (const shot of shots)
    if (shot.active && near(shot, center, r)) {
      shot.kill();
      absorbed++;
    }
  return absorbed;
}

export function inBelt(point: Point, center: Point & { displayWidth: number }, slope: number, r: number) {
  const dx = point.x - center.x;
  return Math.abs(dx) < center.displayWidth * 0.38 && Math.abs(point.y - center.y - slope * dx) < r * 0.71;
}

export function sweepRotor(center: Point & { rotation: number }, r: number, shots: readonly Shot[]) {
  const reach = r * 2.7;
  const dx = Math.cos(center.rotation) * r * 2.7,
    dy = Math.sin(center.rotation) * r * 2.7;
  for (const shot of shots) {
    if (!shot.active || !near(shot, center, reach)) continue;
    if (near(shot, center, r) || Math.abs((shot.x - center.x) * dy - (shot.y - center.y) * dx) < reach * 10)
      shot.kill();
  }
}

export function bend(
  shots: readonly Shot[],
  center: Point,
  r: number,
  dt: number,
  field: 'gravity' | 'repulsion',
  allegiance: 'incoming' | 'friendly'
) {
  for (const b of shots) {
    if (!b.active || !near(b, center, r)) continue;
    const dx = center.x - b.x;
    const force = field === 'gravity' ? Math.max(-290, Math.min(290, dx * 3)) : (dx > 0 ? -1 : 1) * 1800;
    deflect(b, force * dt * 0.001, allegiance === 'friendly');
  }
}

export function deflect(b: Shot, change: number, friendly: boolean) {
  const v = b.body!.velocity;
  const vx = Math.max(-300, Math.min(300, v.x + change));
  b.setVelocityX(vx).setRotation(Math.atan2(-vx, v.y) + (friendly ? Math.PI : 0));
}
