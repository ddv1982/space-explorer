/// <reference types="bun" />
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { createSeededRandom } from '../src/utils/seededRandom';

// bun scripts/auroraFerry.ts [lantern|clipper|twin] [output.webp]
// Each 384 × 192 tile shares the keel pivot (216,128). Light and foam
// overlap the hull, but the lake's mirrored strokes stay level.
const designs = {
  lantern: { bridge: 0, stacks: [149], rake: 9, prow: 87 },
  clipper: { bridge: 8, stacks: [153], rake: 22, prow: 78 },
  twin: { bridge: -3, stacks: [125, 160], rake: 5, prow: 93 },
};

function gradient(id: string, colors: string[], horizontal = false) {
  return `<linearGradient id="${id}" x2="${+horizontal}" y2="${+!horizontal}">
    ${colors.map((c, i) => `<stop offset="${i / (colors.length - 1)}" stop-color="#${c}"/>`).join('')}
  </linearGradient>`;
}

function lamp(x: number, y: number, radius: number, colour: string) {
  return `<g transform="translate(${x} ${y})">
    <circle r="${radius}" fill="url(#${colour})"/>
    <circle r="4" fill="${colour === 'sea' ? '#83ffe9' : '#ffb553'}"/>
    <circle r="2.6" fill="#ffffdd"/>
  </g>`;
}

function funnel(x: number, rake: number) {
  return `<g transform="translate(${x} 71) skewX(${rake})">
    <path d="M-14 3L-11 -37H11L14 3Z" fill="url(#stack)" stroke="#142635" stroke-width="3"/>
    <path d="M-13 -30H13V-20H-13Z" fill="url(#copper)"/>
    <path d="M-15 -37Q0 -41 15 -37V-32H-15Z" fill="#183039"/>
    <path d="M-15 -37Q0 -41 15 -37" stroke="#ffe0a2" stroke-width="2" fill="none"/>
  </g>`;
}

function streak(x: number, y: number, w: number, h: number, color: string, opacity: number) {
  return `<path fill="#${color}" opacity="${opacity}" d="M${x} ${y}q${w * 0.6} ${-h} ${w} 0l${-w * 0.65} ${h * 0.6}Z"/>`;
}

function lake() {
  const random = createSeededRandom('Bellwater');
  let mirror = '',
    foam = '';
  for (let y = 0; y < 58; y += 4) {
    const shift = (random() - 0.5) * (6 + y * 0.55);
    mirror += `<svg y="${128 + y}" width="384" height="${4 - y / 30}" overflow="hidden">
      <use xlink:href="#boat" opacity="${0.93 - y * 0.015}" transform="translate(${shift} ${64 - y}) scale(1 -.5)"/>
    </svg>`;
  }
  for (let i = 0; i < 80; i++) {
    const x = [101, 138, 175, 206, 245, 270, 325][i % 7];
    const y = random() * 49;
    mirror += streak(
      x - 14 + random() * 19,
      132 + y,
      4 + random() * 21,
      1 + random() * 3,
      x === 325 ? 'a1ffef' : i % 3 ? 'ffbb54' : 'fff2bb',
      random() * (1 - y / 60)
    );
  }
  for (let i = 0; i < 160; i++) {
    const x = 4 + random() * 310;
    const spread = (320 - x) * 0.055;
    const y = 129 + (random() > 0.4 ? 1 : -0.5) * spread * (0.25 + random()) + random() * 4;
    foam += streak(
      x,
      y,
      random() * 42 + 3,
      1 + random() * 3.5,
      i % 3 ? 'edfff9' : '74dcca',
      (0.14 + random() * 0.75) * Math.min(x / 88, 1)
    );
  }
  for (let i = 0; i < 46; i++) {
    const x = random() * 40;
    foam += `<circle cx="${292 + x}" cy="${130 - random() * (4 + 0.36 * x)}" r="${random() * 2}" fill="#f3ffef" opacity="${random()}"/>`;
  }
  return { mirror, foam };
}

function painting(design: keyof typeof designs) {
  const { bridge, stacks, rake, prow } = designs[design];
  const random = createSeededRandom('Lumen enamel');
  const { mirror, foam } = lake();
  let scuffs = '',
    windows = '',
    glow = '';
  for (let i = 0; i < 240; i++) {
    scuffs += streak(
      86 + random() * 246,
      93 + random() * 38,
      1 + random() * 29,
      random() * 3,
      i % 2 ? '0d2832' : 'b1efcf',
      random() * 0.34
    );
  }
  for (let i = 0; i < 8; i++) {
    const x = 124 + i * 19;
    const pane = `x="${x}" y="77" width="14" height="19" rx="3"`;
    windows += `<rect ${pane} fill="url(#glass)" stroke="#142c33" stroke-width="2"/>
      <path d="M${x + 1} 87l7 -9h5l-12 15Z" fill="#d2fff9" opacity=".36"/>`;
    glow += `<rect ${pane} fill="url(#lit)" opacity="${[0.98, 0.56, 0.86, 0.23, 1, 0.78, 0.48, 0.93][i]}"/>
      <ellipse cx="${x + 7}" cy="87" rx="21" ry="18" fill="url(#amber)" opacity=".42"/>`;
  }
  const arch = `M86 96Q184 107 284 99Q314 97 346 ${prow}Q331 117 301 128H115Q92 120 86 96Z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="768" height="384">
  <defs>
    ${gradient('enamel', ['6be1c8', '178d89', '0f6268', '102f3e'])}
    ${gradient('porcelain', ['fffbd8', 'e9e3be', 'aac8bd', '739f9c'])}
    ${gradient('stack', ['73958a', '197677', '154855', '152c37'], true)}
    ${gradient('copper', ['a1532a', 'f4aa52', 'fff4b0', 'e6973d', '9d5736'], true)}
    ${gradient('glass', ['11293b', '245766', '81bab0'])}
    ${gradient('lit', ['f78c26', 'ffdb78', 'ffffcf'])}
    <radialGradient id="amber"><stop stop-color="#fffad4"/><stop offset=".29" stop-color="#ffbf43" stop-opacity=".85"/><stop offset="1" stop-color="#ff8126" stop-opacity="0"/></radialGradient>
    <radialGradient id="sea"><stop stop-color="#ffffff"/><stop offset="1" stop-color="#28ffd2" stop-opacity="0"/></radialGradient>
    <clipPath id="hull"><path d="${arch}"/></clipPath>
    <g id="boat" stroke-linejoin="round">
      ${stacks.map((x) => funnel(x, rake)).join('')}
      <path d="M101 68Q145 55 193 11Q221 46 307 92" fill="none" stroke="#20393d" stroke-width="1.6"/>
      <path d="M190 72L191 6H195L197 72Z" fill="#142d39"/>
      <path d="M191 9C170 2 165 17 141 9L153 19L142 29C163 35 173 18 191 27Z" fill="#d8622c" stroke="#7b3923" stroke-width="1.5"/>
      <path d="M190 9C171 3 165 18 142 10L154 16Q165 20 179 13L186 25H190Z" fill="#ffc15b"/>
      <path d="M147 28Q166 33 183 24L178 18Q163 25 153 22Z" fill="#963820"/>
      <g transform="translate(0 ${bridge})">
        <path d="M195 76L205 45H265L262 60L277 76Z" fill="url(#porcelain)" stroke="#122934" stroke-width="3"/>
        <path d="M208 47H264L260 60H205Z" fill="url(#glass)"/>
        <path d="M210 50H260L257 55H209Z" fill="#f7cf80"/>
        <path d="M222 46L220 60M241 46L240 60M254 46L251 60" stroke="#19303a" stroke-width="4"/>
        <path d="M196 47L207 37Q224 32 258 36L274 45Z" fill="url(#enamel)" stroke="#102b37" stroke-width="3"/>
        <path d="M196 45L274 43" stroke="url(#copper)" stroke-width="4"/>
        <path d="M206 38Q225 33 257 36" fill="none" stroke="#fffacc" stroke-width="2.6"/>
      </g>
      <path d="M101 102L115 71H271L289 103Z" fill="url(#porcelain)" stroke="#122e39" stroke-width="4"/>
      <path d="M99 73L114 63Q207 59 270 64L285 72Z" fill="url(#enamel)" stroke="#19323d" stroke-width="3"/>
      <path d="M104 69Q182 64 277 68L283 72H98Z" fill="url(#porcelain)"/>
      ${windows}
      <path d="M110 100H286L278 96H116Z" fill="#64432b"/>
      <path d="M289 101V88L325 ${prow - 6}V98M305 98V85M96 99V84H109" fill="none" stroke="#21383f" stroke-width="2.6"/>
      <path d="${arch}" fill="url(#enamel)" stroke="#0d2733" stroke-width="4"/>
      <g clip-path="url(#hull)">
        <path d="M85 102Q164 116 279 107Q320 106 348 82L332 120L161 135H87Z" fill="#125c65"/>
        <path d="M94 111Q292 135 339 94Q301 135 293 136H85Z" fill="#142e3c"/>
        <path d="M114 121Q270 131 315 112L297 130H114Z" fill="#091e30"/>
        <path d="M286 99L261 124L295 116L338 82Z" fill="#39b4a1"/>
        ${scuffs}
        <path d="M84 95Q243 118 347 ${prow - 2}" stroke="url(#copper)" stroke-width="12" fill="none"/>
        <path d="M95 108Q194 127 315 106" stroke="#eabd69" stroke-width="2.2" fill="none"/>
      </g>
      <path d="M85 95Q184 106 283 98Q314 96 347 ${prow - 1}" fill="none" stroke="url(#porcelain)" stroke-width="4"/>
      <path d="M291 113A10 10 0 1 1 307 108M287 114L311 107" fill="none" stroke="#ffe4a0" stroke-width="3"/>
      <path d="M94 99Q120 106 112 121L101 118Z" fill="#122d35"/>
      ${lamp(101, 90, 10, 'amber')}${lamp(325, prow - 6, 11, 'sea')}${lamp(193, 7, 6, 'amber')}
    </g>
  </defs>
  ${mirror}
  <use xlink:href="#boat" x="384"/>
  <g transform="translate(0 192)">
    ${glow}
    <g transform="translate(0 ${bridge})">
      <path d="M208 49H219L217 58H207ZM224 49H238L237 58H222ZM243 49H251L248 58H242ZM255 49H262L259 58H253Z" fill="url(#lit)"/>
      <ellipse cx="237" cy="54" rx="50" ry="23" fill="url(#amber)" opacity=".43"/>
    </g>
    ${lamp(101, 90, 18, 'amber')}${lamp(325, prow - 6, 21, 'sea')}${lamp(193, 7, 7, 'amber')}
  </g>
  <g transform="translate(384 192)">
    <path d="M7 138L99 126L308 126L345 133L259 131L96 137L17 150L124 132Z" fill="#8deedd" opacity=".52"/>
    <path d="M57 134Q102 128 106 119Q127 134 234 129L98 132Z" fill="#eaffef" opacity=".82"/>
    <path d="M244 131Q303 126 316 115L311 122L331 115L326 122L351 130L320 126L335 132L305 128Z" fill="#dcfff6"/>
    ${foam}
  </g>
</svg>`;
}

const [, , design = 'lantern', destination = join(import.meta.dir, '../public/assets/surfaces/ferry.webp')] =
  process.argv;
if (design !== 'lantern' && design !== 'clipper' && design !== 'twin')
  throw new Error('Expected lantern, clipper or twin');
const png = execFileSync('rsvg-convert', [], { input: painting(design), maxBuffer: 2 * 1024 * 1024 });
const encoded = execFileSync('cwebp', ['-quiet', '-q', '91', '-m', '6', '-sharp_yuv', '-o', '-', '--', '-'], {
  input: png,
});
if (encoded.length > 65 * 1024) throw new Error(`Ferry exceeds 65 KiB: ${encoded.length} bytes`);
await Bun.write(destination, encoded);
console.log(design, destination, encoded.length);
