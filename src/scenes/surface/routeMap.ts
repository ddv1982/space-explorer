import { circumference, westEdge, crossings, landings, longitude } from '@/systems/exploration/survey';
import { sectors, cell } from '@/systems/exploration/surveyTools';
import { terrain } from '@/systems/exploration/terrain';
import type { Surface } from '@/config/surfaces';
import { flags } from '@/config/discoveries';

// Unroll the same circular height field the wheels use. No canvas is kept
// alive by the renderer while the journal is closed.
interface MapView {
  world: Surface;
  mask: number;
  visited: number;
  ports: number;
  points: number[];
  focus?: number;
  land: number;
  position?: number;
  storm?: number;
  full: boolean;
  forks: [number, number];
}
export function routeMap(
  canvas: HTMLCanvasElement,
  { world, mask, visited, ports, points, focus, land, position, storm = 1, full, forks }: MapView
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  if (!canvas.clientWidth || !canvas.clientHeight) return;
  const scale = Math.min(2, window.devicePixelRatio);
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  if (canvas.width !== Math.floor(w * scale) || canvas.height !== Math.floor(h * scale)) {
    canvas.width = w * scale;
    canvas.height = h * scale;
  }
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.setLineDash([]);
  const style = getComputedStyle(canvas);
  const color = (key: string) => style.getPropertyValue(key).trim();
  const gold = color('--t-gold'),
    ink = color('--t-primary'),
    mint = color('--selected-edge');
  const px = (x: number) => ((longitude(x) - westEdge) * w) / circumference;
  const y = (x: number) => h * 0.62 - (terrain(world, x) * h) / 520;
  const tint = '#' + world.colour.toString(16).padStart(6, '0');

  const fill = ctx.createLinearGradient(0, h * 0.35, 0, h);
  fill.addColorStop(0, tint + '99');
  fill.addColorStop(1, tint + '0a');
  const path = new Path2D();
  for (let i = 0; i <= w; i += 2) path.lineTo(i, y(westEdge + (i * circumference) / w));
  ctx.strokeStyle = tint;
  ctx.lineWidth = 1.4;
  ctx.stroke(path);
  path.lineTo(w, h);
  path.lineTo(0, h);
  path.closePath();
  ctx.fillStyle = fill;
  ctx.fill(path);
  const known = (x: number) => full || !!(mask & flags.circuit) || !!(visited & (1 << cell(x)));
  for (let i = 0; i < sectors; i++) {
    const x = (i * w) / sectors;
    if (!known(westEdge + ((i + 0.5) * circumference) / sectors)) {
      ctx.fillStyle = '#06122377';
      ctx.fillRect(x, 0, w / sectors + 1, h);
      ctx.fillStyle = '#a8cded4a';
      ctx.fillRect(x + 1, h * (0.58 + Math.sin(i * 0.65) * 0.05), w / sectors - 3, 1);
    }
  }
  if (mask & flags.wonder || known(forks[0]) || known(forks[1])) {
    const [west, east] = forks;
    ctx.beginPath();
    ctx.strokeStyle = mask & flags.wonder ? mint : color('--t-secondary');
    ctx.setLineDash([5, 4]);
    ctx.moveTo(px(west), y(west));
    ctx.quadraticCurveTo(px((west + east) / 2), h * 0.08, px(east), y(east));
    ctx.stroke();
  }
  const centre = (px(crossings[0]) + px(crossings[1])) / 2;
  const radius = w * 0.15;
  const front = ctx.createRadialGradient(centre, h * 0.28, 0, centre, h * 0.28, radius);
  front.addColorStop(0, gold + '66');
  front.addColorStop(1, gold + '00');
  ctx.globalAlpha = mask & flags.station ? 0.2 : 0.3 + 0.7 * storm;
  ctx.fillStyle = front;
  ctx.fillRect(centre - radius, 0, radius * 2, h);
  ctx.globalAlpha = 1;
  ctx.fillStyle = gold;
  ctx.textAlign = 'center';
  const caption = (text: string, x: number, top: boolean) => {
    ctx.save();

    ctx.font = (h < 95 ? 11 : 13) + 'px ' + style.fontFamily;
    ctx.shadowColor = '#030916';
    ctx.shadowBlur = 4;
    ctx.fillText(text, x, top ? 13 : h - 4);
    ctx.restore();
  };
  caption(mask & flags.station ? 'CALM' : 'FRONT', centre, true);
  for (const [i, x] of landings.entries())
    if (ports & (1 << i)) {
      ctx.fillStyle = ink;
      ctx.fillRect(px(x) - 0.7, y(x) - 16, 1.4, 16);
      ctx.fillRect(px(x), y(x) - 16, 7, 4);
    }
  for (const [i, x] of points.entries())
    if (mask & (1 << i) || known(x)) {
      ctx.save();
      ctx.translate(px(x), y(x));
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = mask & (1 << i) ? mint : color('--t-muted');
      ctx.fillRect(-2.5, -2.5, 5, 5);
      ctx.restore();
    }
  const mark = (x: number, colour: string, dir: number) => {
    const at = px(x);
    const top = y(x) - dir * 6;
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(at, top);
    ctx.lineTo(at - 5, top - 8 * dir);
    ctx.lineTo(at + 5, top - 8 * dir);
    ctx.fill();
  };
  if (focus !== undefined) mark(focus, gold, 1);
  if (position !== undefined) mark(position, ink, -1);
  ctx.fillStyle = ink;
  caption(position === undefined ? 'START' : 'SHIP', px(land), false);
}
