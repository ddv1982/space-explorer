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
  focus: number;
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
  const width = canvas.clientWidth,
    height = canvas.clientHeight;
  const w = 1600,
    h = 260;
  canvas.width = width * scale;
  canvas.height = height * scale;
  ctx.scale(scale, scale);
  ctx.scale(width / w, height / h);
  const label = width < 500 ? 40 : 26;
  const px = (x: number) => ((longitude(x) - westEdge) * w) / circumference;
  const y = (x: number) => h * 0.62 - terrain(world, x) * 0.5;
  const tint = '#' + world.colour.toString(16).padStart(6, '0');
  ctx.clearRect(0, 0, w, h);
  const fill = ctx.createLinearGradient(0, 90, 0, h);
  fill.addColorStop(0, tint + '99');
  fill.addColorStop(1, tint + '0a');
  const path = new Path2D();
  for (let i = 0; i <= w; i += 2) path.lineTo(i, y(westEdge + (i * circumference) / w));
  ctx.strokeStyle = tint;
  ctx.lineWidth = 2;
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
      ctx.fillRect(x + 4, h * 0.58 + Math.sin(i * 0.65) * 12, w / sectors - 9, 3);
    }
  }
  if (mask & flags.wonder || known(forks[0]) || known(forks[1])) {
    const [west, east] = forks;
    ctx.beginPath();
    ctx.strokeStyle = mask & flags.wonder ? '#9eeedc' : '#acbdd4';
    ctx.setLineDash([9, 7]);
    ctx.moveTo(px(west), y(west));
    ctx.quadraticCurveTo(px((west + east) / 2), 20, px(east), y(east));
    ctx.stroke();
  }
  const centre = (px(crossings[0]) + px(crossings[1])) / 2;
  const front = ctx.createRadialGradient(centre, 75, 0, centre, 75, 200);
  front.addColorStop(0, '#ffc07566');
  front.addColorStop(1, '#ffc07500');
  ctx.globalAlpha = 0.3 + 0.7 * storm;
  ctx.fillStyle = front;
  ctx.fillRect(centre - 200, 0, 400, h);
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#f8cc94';
  ctx.textAlign = 'center';
  const caption = (text: string, x: number, top: boolean) => {
    ctx.save();
    ctx.scale(w / width, h / height);
    ctx.font = 'bold ' + (height < 95 ? 10 : 12) + 'px monospace';
    ctx.shadowColor = '#030916';
    ctx.shadowBlur = 4;
    ctx.fillText(text, (x * width) / w, top ? 15 : height - 6);
    ctx.restore();
  };
  caption(mask & flags.station ? 'CALM' : 'FRONT', centre, true);
  for (const [i, x] of landings.entries())
    if (ports & (1 << i)) {
      ctx.fillStyle = '#deefff';
      ctx.fillRect(px(x) - 1, y(x) - 44, 2, 44);
      ctx.fillRect(px(x), y(x) - 44, 14, 9);
    }
  for (const [i, x] of points.entries())
    if (mask & (1 << i) || known(x)) {
      ctx.save();
      ctx.translate(px(x), y(x));
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = mask & (1 << i) ? '#96ffe3' : '#637e91';
      ctx.fillRect(-6, -6, 12, 12);
      ctx.restore();
    }
  const mark = (x: number, colour: string, dir: number) => {
    const at = px(x);
    const top = y(x) - dir * 17;
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(at, top);
    ctx.lineTo(at - label * 0.5, top - label * dir);
    ctx.lineTo(at + label * 0.5, top - label * dir);
    ctx.fill();
  };
  mark(focus, '#ffcd70', 1);
  if (position !== undefined) mark(position, '#e0ffff', -1);
  ctx.fillStyle = '#d5efff';
  caption(position === undefined ? 'START' : 'SHIP', px(land), false);
}
