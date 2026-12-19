import type { Voice } from '@/config/nightLetters';
import { h } from '@/ui/dom';

// One illustration per open Memories page. The two correspondents draw
// separate strokes, so either discovery order leaves space for the reply.
export function starChart(first: Voice, last: Voice, letters: number[]) {
  const page = h('canvas', { width: 960, height: 432, className: 'folio__stars', 'aria-hidden': 'true' });
  const ctx = page.getContext('2d');
  if (!ctx) return '';
  ctx.scale(3, 3);
  // A faint curtain of light in the margin, away from the ink.
  const wash = ctx.createLinearGradient(0, -46, 0, 0);
  wash.addColorStop(0, '#31d4df00');
  wash.addColorStop(0.88, '#39ecdb44');
  wash.addColorStop(1, '#67f9ff00');
  ctx.fillStyle = wash;
  for (let x = 0; x < 320; x++) {
    const y = 19 + 13 * Math.cos(x * 0.038) + 6 * Math.sin(x * 0.09);
    ctx.setTransform(3, 0, 0, 3, 3 * x, 3 * y);
    ctx.globalAlpha = 0.6 + 0.19 * Math.sin(x * 11) + 0.16 * Math.sin(x * 0.37);
    ctx.fillRect(0, -46, 1, 46);
  }
  ctx.globalAlpha = 1;
  ctx.setTransform(3, 0, 0, 3, 0, 0);
  ctx.fillStyle = '#d1eeff88';
  for (let i = 1; i < 200; i++) {
    const r = i % 7 ? 0.48 : 0.95;
    ctx.fillRect((i * 137) % 320, (i * i * 31 + i * 5) % 143, r, r);
  }
  for (const voice of [first, last]) {
    const [where, , points] = voice;
    if (!letters[where - 1]) continue;
    const colour = voice === first ? '#ffc775' : '#8cdeff';
    ctx.strokeStyle = colour + '99';
    ctx.lineWidth = 0.65;
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.stroke();
    for (const [i, [x, y]] of points.entries()) {
      const r = i % 3 ? 9 : 19;
      const light = ctx.createRadialGradient(x, y, 0, x, y, r);
      light.addColorStop(0, 'white');
      light.addColorStop(0.09, colour);
      light.addColorStop(0.24, colour + '66');
      light.addColorStop(0.58, colour + '18');
      light.addColorStop(1, colour + '00');
      ctx.fillStyle = light;
      ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
      ctx.fillStyle = '#fffe';
      ctx.beginPath();
      ctx.moveTo(x - r * 0.74, y);
      ctx.lineTo(x - 0.65, y - 0.45);
      ctx.lineTo(x, y - r * 0.85);
      ctx.lineTo(x + 0.55, y - 0.4);
      ctx.lineTo(x + r * 0.74, y);
      ctx.lineTo(x + 0.6, y + 0.5);
      ctx.lineTo(x, y + r * 0.85);
      ctx.lineTo(x - 0.55, y + 0.5);
      ctx.fill();
    }
  }
  return page;
}
