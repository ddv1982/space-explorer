/// <reference types="bun" />
/**
 * Paints the ground flown over in a set piece: lit rock, plus a packed sheet for height, crust and soot.
 *
 *   bun scripts/lowPass/bake.ts            write public/assets/lowpass
 *   bun scripts/lowPass/bake.ts --draft    half-size PNG with the lava composited
 */
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { metalArgs } from '../perf/renderer';
import { canyon } from './canyon';

const draft = process.argv.includes('--draft');
const SOURCE = 'output/lowpass';
const PUBLIC = 'public/assets/lowpass';

function paint({ source, pass, width }: { source: string; pass: number; width: number }) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = width * 2;
  const gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false })!;
  const program = gl.createProgram()!;
  const vertex = '#version 300 es\nvoid main(){gl_Position=vec4(vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.,0,1);}';
  for (const [type, code] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, source],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, code);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader)!);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  gl.useProgram(program);
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.uniform2f(gl.getUniformLocation(program, 'uSize'), canvas.width, canvas.height);
  gl.uniform1i(gl.getUniformLocation(program, 'uPass'), pass);
  // Small tiles keep one long shader from tripping the GPU watchdog.
  gl.enable(gl.SCISSOR_TEST);
  const tile = 128;
  for (let y = 0; y < canvas.height; y += tile)
    for (let x = 0; x < width; x += tile) {
      gl.scissor(x, y, tile, tile);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
  gl.finish();
  return canvas.toDataURL('image/png');
}

function encode(input: string, output: string, quality: string) {
  const run = Bun.spawnSync(['cwebp', '-quiet', '-m', '6', '-q', quality, input, '-o', output]);
  if (run.exitCode) throw Error(run.stderr.toString());
}

mkdirSync(SOURCE, { recursive: true });
mkdirSync(PUBLIC, { recursive: true });
const browser = await chromium.launch({ args: metalArgs });
try {
  const page = await browser.newPage();
  for (const [pass, name, width, quality] of [
    [0, 'cinderreach', 1536, '82'],
    [1, 'cinderreach-relief', 768, '92'],
  ] as const) {
    const png = await page.evaluate(paint, {
      source: canyon,
      pass: draft && !pass ? 2 : pass,
      width: draft ? width / 2 : width,
    });
    const file = join(SOURCE, name + '.png');
    writeFileSync(file, Buffer.from(png.slice(png.indexOf(',') + 1), 'base64'));
    if (draft) continue;
    const output = join(PUBLIC, name + '.webp');
    encode(file, output, quality);
    console.log(output, Bun.file(output).size);
  }
} finally {
  await browser.close();
}
