import type { Voice } from '@/config/nightLetters';
import { h } from '@/ui/dom';

// One illustration per open Memories page. The two correspondents draw
// separate strokes, so either discovery order leaves space for the reply.
export function starChart(first: Voice, last: Voice, letters: number[]) {
  const page = h('canvas', { width: 960, height: 432, className: 'folio__stars', 'aria-hidden': 'true' });
  const ctx = page.getContext('2d');
  if (!ctx) return '';
  ctx.scale(3, 3);
  const glint = new Path2D('M-14 0L-.6 -.5 0 -16 .6 -.5 14 0 .6 .5 0 16 -.6 .5Z');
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
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(r / 19, r / 19);
      ctx.fill(glint);
      ctx.restore();
    }
  }
  return page;
}
