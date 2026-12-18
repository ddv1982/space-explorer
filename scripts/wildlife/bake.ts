/// <reference types="bun" />
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { surfaces } from '../../src/config/surfaces';
import type { render } from './illustration';

declare global {
  interface Window {
    renderSpecies: typeof render;
  }
}

const directory = 'public/assets/wildlife';
mkdirSync(directory, { recursive: true });
const bundle = await Bun.build({
  entrypoints: [join(import.meta.dir, 'illustration.ts')],
  target: 'browser',
  minify: true,
});
if (!bundle.success) throw new Error(bundle.logs.join('\n'));
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.addScriptTag({ type: 'module', content: await bundle.outputs[0].text() });
  await page.waitForFunction(() => !!window.renderSpecies);
  for (const { event, speciesFrame } of surfaces) {
    if (process.argv.length > 2 && !process.argv.includes(event)) continue;
    const png = await page.evaluate((spec) => window.renderSpecies(spec), { event, speciesFrame });
    const output = directory + '/' + event + '.webp';
    const result = Bun.spawnSync(
      [
        'cwebp',
        '-quiet',
        '-q',
        speciesFrame.frameWidth > 256 ? '83' : '88',
        '-m',
        '6',
        '-sharp_yuv',
        '-o',
        output,
        '--',
        '-',
      ],
      {
        stdin: Buffer.from(png.split(',')[1], 'base64'),
      }
    );
    if (result.exitCode) throw new Error(result.stderr.toString());
    console.log(event, Bun.file(output).size);
  }
} finally {
  await browser.close();
}
