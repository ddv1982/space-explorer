import type { Page } from '@playwright/test';

export const metalArgs = ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'];

export function renderer(page: Page) {
  return page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('#game-root > canvas')!;
    const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
    const debug = gl?.getExtension('WEBGL_debug_renderer_info');
    return debug ? String(gl!.getParameter(debug.UNMASKED_RENDERER_WEBGL)) : null;
  });
}
