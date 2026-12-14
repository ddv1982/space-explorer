import type Phaser from 'phaser';
import { h, mountUiLayer } from '@/ui/dom';
import { colorToHexString } from '@/utils/colorUtils';

type Image = Phaser.GameObjects.Image;

/**
 * The game backbuffer runs at one pixel per CSS pixel. On dense screens keep just
 * the rear hull at its native resolution, reusing the decoded film and fittings.
 * Only a change of bank or equipment needs a redraw, travel is a CSS transform.
 */
export function hullDetail(ship: Image, fittings: Image) {
  if (window.devicePixelRatio <= 1 || ship.frame.cutWidth <= ship.displayWidth) return;
  const size = ship.frame.cutWidth;
  const canvas = h('canvas', { width: size, height: size, 'aria-hidden': 'true' });
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const layer = mountUiLayer();
  layer.style.zIndex = '1';
  canvas.style.transformOrigin = '0 0';
  layer.append(canvas);
  ship.setVisible(false);
  fittings.setVisible(false);
  let pose: Phaser.Textures.Frame | undefined;
  let equipment: Phaser.Textures.Frame | undefined;
  let tint: number | undefined;

  const draw = (frame: Phaser.Textures.Frame, w: number, h: number) => {
    ctx.drawImage(
      frame.source.image as CanvasImageSource,
      frame.cutX,
      frame.cutY,
      frame.cutWidth,
      frame.cutHeight,
      (size - w) / 2,
      (size - h) / 2,
      w,
      h
    );
  };
  const sync = (equipped: boolean, fade = 0) => {
    const fitting = equipped ? fittings.frame : undefined;
    if (pose !== ship.frame || equipment !== fitting || tint !== ship.tintTopLeft) {
      pose = ship.frame;
      equipment = fitting;
      tint = ship.tintTopLeft;
      ctx.clearRect(0, 0, size, size);
      draw(pose, size, size);
      if (tint !== 0xffffff) {
        ctx.globalCompositeOperation = 'multiply';
        ctx.fillStyle = colorToHexString(tint);
        ctx.fillRect(0, 0, size, size);
        ctx.globalCompositeOperation = 'destination-in';
        draw(pose, size, size);
        ctx.globalCompositeOperation = 'source-over';
      }
      if (fitting) draw(fitting, fittings.displayWidth / ship.scaleX, fittings.displayHeight / ship.scaleY);
    }
    const opacity = Math.max(0, Math.min(1, ship.alpha * (1 - fade)));
    canvas.style.transform = `translate(${ship.x}px,${ship.y}px) rotate(${ship.rotation}rad) scale(${ship.scaleX},${ship.scaleY}) translate(-50%,-50%)`;
    canvas.style.opacity = String(opacity);
    canvas.style.visibility = opacity > 0 ? 'visible' : 'hidden';
  };
  return { sync, destroy: () => layer.remove() };
}
