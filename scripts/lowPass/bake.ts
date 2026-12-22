/// <reference types="bun" />
/**
 * Paints the ground flown over in a set piece: lit rock, plus a packed sheet for height, crust and soot.
 *
 *   bun scripts/lowPass/bake.ts            write public/assets/lowpass
 *   bun scripts/lowPass/bake.ts --only gearhaven
 *   bun scripts/lowPass/bake.ts --draft    half-size PNG, with Cinderreach's lava composited
 */
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { metalArgs } from '../perf/renderer';
import { canyon } from './canyon';
import { geode } from './geode';
import { carcass, ribs } from './carcass';
import { chorale } from './chorale';
import { clockwork, gears } from './clockwork';
import { eyewall } from './eyewall';
import { floes } from './floes';
import { heliostat } from './heliostat';
import { honeycomb } from './honeycomb';
import { leviathan } from './leviathan';
import { nocturne } from './nocturne';
import { orchard } from './orchard';
import { rings } from './rings';
import { shatter } from './shatter';

const draft = process.argv.includes('--draft');
const only = process.argv[process.argv.indexOf('--only') + 1];
const GROUNDS = {
  'lumen-gate': rings,
  'mira-shoal': eyewall,
  cinderreach: canyon,
  gearhaven: clockwork,
  'korra-vale': geode,
  'bastion-fall': carcass,
  'vesper-nine': chorale,
  'umbral-rook': nocturne,
  'hive-lathe': honeycomb,
  'omega-spire': shatter,
  aurelia: orchard,
  ilyra: floes,
  nacre: leviathan,
  solenne: heliostat,
};
/** Whatever turns, swings or passes over a ground has a sheet of its own. */
const MOVING: Record<string, { name: string; source: string; size: { width: number; height: number } } | undefined> = {
  gearhaven: { name: 'gears', source: gears, size: { width: 1536, height: 768 } },
  'bastion-fall': { name: 'ribs', source: ribs, size: { width: 1024, height: 512 } },
};
const SOURCE = 'output/lowpass';
const PUBLIC = 'public/assets/lowpass';

function paint({ source, pass, width, height }: { source: string; pass: number; width: number; height: number }) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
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
  const tile = 64;
  const wait = new Uint8Array(4);
  for (let y = 0; y < canvas.height; y += tile)
    for (let x = 0; x < width; x += tile) {
      gl.scissor(x, y, tile, tile);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, wait);
    }
  if (gl.isContextLost()) throw Error('The GPU gave up on this ground');
  if (pass !== 1) return canvas.toDataURL('image/png');
  // Lossy WebP halves the resolution of colour. Height goes in grey on the left, the soft masks on the right.
  const sheet = document.createElement('canvas');
  sheet.width = width * 2;
  sheet.height = height;
  const context = sheet.getContext('2d', { willReadFrequently: true })!;
  context.drawImage(canvas, 0, 0);
  const grey = context.getImageData(0, 0, width, height);
  for (let i = 0; i < grey.data.length; i += 4) grey.data[i + 1] = grey.data[i + 2] = grey.data[i];
  context.putImageData(grey, 0, 0);
  context.drawImage(canvas, width, 0);
  return sheet.toDataURL('image/png');
}

/** Thousands of small roofs, or of small ice, hide what a stronger squeeze costs. */
const SQUEEZED: Record<string, string | undefined> = {
  'umbral-rook': '66',
  'lumen-gate': '62',
  'lumen-gate-form': '66',
};

function encode(input: string, output: string, quality: string) {
  const run = Bun.spawnSync(['cwebp', '-quiet', '-m', '6', '-q', quality, input, '-o', output]);
  if (run.exitCode) throw Error(run.stderr.toString());
}

function save(name: string, png: string, quality: string) {
  const file = join(SOURCE, name + '.png');
  writeFileSync(file, Buffer.from(png.slice(png.indexOf(',') + 1), 'base64'));
  if (draft) return;
  const output = join(PUBLIC, name + '.webp');
  encode(file, output, quality);
  console.log(output, Bun.file(output).size);
}

mkdirSync(SOURCE, { recursive: true });
mkdirSync(PUBLIC, { recursive: true });
const browser = await chromium.launch({ args: metalArgs });
try {
  const page = await browser.newPage();
  for (const [world, source] of Object.entries(GROUNDS)) {
    if (process.argv.includes('--only') && world !== only) continue;
    for (const [pass, name, width, quality] of [
      [0, world, 1536, '82'],
      [1, `${world}-form`, 768, '92'],
    ] as const) {
      const png = await page.evaluate(paint, {
        source,
        pass: draft && !pass && world === 'cinderreach' ? 2 : pass,
        width: draft ? width / 2 : width,
        height: draft ? width : width * 2,
      });
      save(name, png, SQUEEZED[name] ?? quality);
    }
    const moving = MOVING[world];
    if (moving) save(moving.name, await page.evaluate(paint, { source: moving.source, pass: 0, ...moving.size }), '90');
  }
} finally {
  await browser.close();
}
