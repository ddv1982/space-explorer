import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';

// Both passenger states share a sheet. The narrow, distant train needs
// larger panes and stronger value separation than the foreground brass.
function railway() {
  const canvas = document.createElement('canvas');
  const pen = canvas.getContext('2d')!;
  function wash(y: number, h: number, ...colors: string[]) {
    const gradient = pen.createLinearGradient(0, y, 0, y + h);
    colors.forEach((c, i) => gradient.addColorStop(i / (colors.length - 1), c));
    return gradient;
  }
  function fill(color: string | CanvasGradient, d: string) {
    pen.fillStyle = color;
    pen.fill(new Path2D(d));
  }
  function dot(x: number, y: number, radius: number, color: string) {
    pen.fillStyle = color;
    pen.beginPath();
    pen.arc(x, y, radius, 0, Math.PI * 2);
    pen.fill();
  }
  canvas.width = 1280;
  canvas.height = 152;
  pen.scale(2, 2);
  for (let row = 0; row < 2; row++) {
    pen.save();
    pen.translate(2, 38 * row);
    fill('#221a29', 'M20 24H598V30H20Z');
    for (let i = 0; i < 6; i++) {
      pen.save();
      pen.translate(106 * i, 0);
      const cab = i === 5;
      for (const x of [18, 79]) {
        pen.fillStyle = '#171624';
        pen.fillRect(x - 10, 28, 20, 7);
        for (const a of [-6, 6]) {
          dot(x + a, 34, 3.8, '#201a24');
          dot(x + a, 34, 2, '#995b37');
        }
      }
      fill('#3c2732', 'M10 8L14 3H38V8ZM51 8L54 1H61L73 8Z');
      const body = cab
        ? 'M0 29V12Q0 6 10 5H65Q77 5 88 15L103 26Q107 32 97 32H10Z'
        : 'M0 25V13Q0 5 12 5H91Q102 5 102 13V27L96 32H7Z';
      fill(wash(5, 27, '#ffdb91', '#693d36', '#211827', '#283444', '#985333', '#281a2c'), body);
      fill('#241929', 'M4 13H72V24H4Z');
      for (let j = 0; j < (cab ? 5 : 6); j++) {
        const x = 6 + j * 13;
        pen.fillStyle = wash(13, 10, '#fff3bb', i % 2 ? '#fbb85b' : '#ffc776', '#af562d');
        pen.fillRect(x, 13, 10, 9);
        if (row && (i * 3 + j) % 4) {
          const seat = x + 3 + ((j + i) % 4);
          dot(seat, 17 + (j % 2), 2, '#34202b');
          dot(seat, 22, 3.4, '#412536');
        }
      }
      if (cab) {
        fill('#ffdb82', 'M75 11L84 15L92 22H76Z');
        dot(98, 26, 3, '#fff5c3');
      } else {
        fill('#a97249', 'M86 10H97V30H86Z');
        fill('#231d30', 'M88 12H95V30H88Z');
        fill('#ffbc65', 'M88 13H95V19H88Z');
      }
      fill('#e29445', 'M4 25H83L75 27H4Z');
      if (!i) dot(3, 25, 2.5, '#ff6133');
      pen.restore();
    }
    pen.restore();
  }
  const coaches = canvas.toDataURL();

  canvas.width = 128;
  canvas.height = 256;
  fill(wash(0, 256, '#453040', '#221e35', '#21192866'), 'M0 7H128V12Q71 20 69 70L73 256H55L59 70Q57 20 0 12Z');
  fill('#aa6a43', 'M0 11Q54 16 60 61V75Q52 19 0 14ZM59 74L62 70V256H57Z');
  fill('#19192c', 'M54 48H74V55H54ZM53 64H75V69H53ZM55 110H73V118H55Z');
  fill('#a86a41', 'M54 50H74V52H54ZM53 64H75V66H53ZM55 110H73V112H55Z');
  for (let x = 0; x < 128; x += 8) {
    pen.fillStyle = '#281c2e';
    pen.fillRect(x, 2, 2, 6);
  }
  fill(wash(0, 8, '#ffa961', '#382a3a', '#151522', '#926248'), 'M0 0H128V8H0Z');
  for (const x of [32, 96]) dot(x, 5, 1.3, '#ffb25d');
  const rail = canvas.toDataURL();

  canvas.width = canvas.height = 224;
  pen.translate(112, 112);
  pen.scale(2, 2);
  const brass = wash(-54, 108, '#fff1c4', '#aa5929', '#fab654', '#71402e', '#361e2a');
  const ring = (r: number, w: number, color: string | CanvasGradient) => {
    pen.beginPath();
    pen.arc(0, 0, r, 0, Math.PI * 2);
    pen.lineWidth = w;
    pen.strokeStyle = color;
    pen.stroke();
  };
  for (let i = 0; i < 32; i++) {
    pen.rotate(Math.PI / 16);
    fill('#352131', 'M-4 -46L-3 -55H3L4 -46Z');
    fill('#ad6233', 'M-3 -45L-2 -54H2L3 -45Z');
    if (i % 4 === 0) {
      fill('#281c2a', 'M-10 -40L-4 -33L-7 -9H6L4 -33L10 -40Z');
      fill('#b6753e', 'M-7 -40L-2 -33L-5 -9H2L1 -33L6 -40Z');
      fill('#ffcc71', 'M-3 -34L-4 -12L-2 -12Z');
    }
  }
  for (const radius of [12, 42]) {
    ring(radius, 14, '#291c2b');
    ring(radius, 10, brass);
    ring(radius - 3, 1.3, '#ffda82');
    ring(radius + 1, 2, '#73342a');
  }
  for (let i = 0; i < 16; i++) {
    pen.rotate(Math.PI / 8);
    dot(0, -43, 2.1, '#48232b');
    dot(-0.3, -43.6, 1.3, '#ffcf80');
  }
  dot(0, 0, 7, '#291b26');
  dot(0, 0, 4, '#c17539');
  dot(-1, -1, 2, '#ffe692');
  return { coaches, rail, escapement: canvas.toDataURL() };
}

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const images = await page.evaluate(railway);
  for (const [name, png] of Object.entries(images)) {
    execFileSync('cwebp', ['-quiet', '-lossless', '-m', '6', '-o', `public/assets/surfaces/${name}.webp`, '--', '-'], {
      input: Buffer.from(png.split(',')[1], 'base64'),
    });
  }
} finally {
  await browser.close();
}
