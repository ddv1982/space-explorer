/// <reference types="bun" />
/** Offline only. Dry run by default. Keep the clean masters in ignored output/. */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { recordings } from '../src/config/story/recordings';
import { live, script, type Voice, type Line } from '../src/config/story/chapters';

const cast: Record<Voice, string> = {
  pilot: 'cgSgspJ2msm6clMCkdW9',
  echo: 'Xb7hH8MSUJpSbSDYk0k2',
  elara: 'EXAVITQu4vr4xnSDxMaL',
  veyra: 'XrExE9yKIg1WjnnlVkGX',
  architect: 'pqHfZKP75CvOlQylNhV4',
  korven: 'N2lVS1w4EtoT3dr4eOWO',
  meridian: 'CwhRBWXzGAHq8TQ4Fs17',
  halcyon: 'pFZP5JQG7iQjIQuC4Bku',
  peregrine: 'IKne3meq5aSn9XLyUdCD',
  orison: 'cjVigY5qzO86Huf0OWal',
};
const direction: Partial<Record<Line, string>> = {
  keeperSong: 'flatly',
  mornings: 'weary',
  stay: 'softly',
  future: 'puzzled',
  ward: 'amused',
  silence: 'softly',
  film12_5: 'quietly',
  missingMemory: 'quietly',
  larkMemory: 'smiling',
  film7_5: 'shaken',
  film4_4: 'quietly',
  handoff: 'relieved',
  launch1: 'concerned',
  launch2: 'confused',
  launch4: 'awed',
  launch5: 'urgent',
  film4_3: 'quietly',
  drive: 'out of breath',
  saved: 'relieved',
  retreat: 'strained',
  spared: 'surprised',
  live: 'relieved',
  meridian: 'strained',
  meridianAid: 'amused',
  bastion: 'urgent',
  contact: 'confident',
  vengeance: 'dryly',
  film12_4: 'gently',
  film12_6: 'softly',
  reckoning: 'softly',
  guardian: 'gently',
  counting: 'softly',
  dinner: 'smiling',
  respect: 'confused',
  debt: 'urgent',
  worried: 'concerned',
  promise: 'determined',
  rematch: 'amused',
  dawn: 'joyful',
};
const model = 'eleven_v4';
const dry = 'output/v10/dry',
  out = 'public/assets/voice';
const render = process.argv.includes('--generate');
const hash = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 12);
const ids = Object.keys(script) as Line[];
const cues = ids.map((id) => {
  const [actor, line] = script[id];
  const spoken = line.replace(/Veyra/g, 'Vayra').replace(/ECHO/g, 'Echo');
  const text = direction[id] ? '[' + direction[id] + '] ' + spoken : spoken;
  const key = hash(JSON.stringify([model, cast[actor], text]));
  return { id, actor, text, key, file: dry + '/' + id + '-' + key + '.mp3' };
});
mkdirSync(dry, { recursive: true });
mkdirSync(out, { recursive: true });
// A fresh checkout contains approved mixes. Missing local masters must never
// cause another paid generation for an unchanged performance.
const updated = cues.filter(
  ({ id, key, file }) =>
    recordings[id]?.[0] !== key ||
    !existsSync(out + '/' + id + '.mp3') ||
    (process.argv.includes('--remix') && existsSync(file))
);
const needed = updated.filter((c) => !existsSync(c.file));
console.log(
  needed.length,
  'new takes,',
  needed.reduce((n, c) => n + c.text.length, 0),
  'characters'
);
if (!render || !updated.length) process.exit(0);
const run = (bin: string, args: string[]) => execFileSync(bin, args, { maxBuffer: 8000000, timeout: 85000 });
const duration = (file: string) =>
  Math.ceil(
    Number(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]).toString()) *
      1000
  );
const bank: Record<string, readonly [string, number]> = Object.fromEntries(ids.map((id) => [id, recordings[id]]));
for (const { id, actor, text, file, key } of updated) {
  if (!existsSync(file)) {
    const sound = run('elevenlabs', [
      'text-to-speech',
      'convert',
      '--voice-id',
      cast[actor],
      '--model-id',
      model,
      '--text',
      text,
      '--output-format',
      'mp3_44100_128',
      '--format',
      'raw',
    ]);
    if (sound.length < 1500 || sound[0] === 123) throw Error('Missing audio for ' + id);
    writeFileSync(file, sound);
  }
  const seconds = duration(file) / 1000;
  const remote = actor === 'elara' && !live(id);
  const radio = id === 'firstEcho' || (actor !== 'echo' && actor !== 'architect' && (actor !== 'elara' || remote));
  const treatment =
    actor === 'architect'
      ? 'asetrate=41000,aresample=44100,aecho=0.9:0.68:65|160:0.27|0.13'
      : radio
        ? 'highpass=f=285,lowpass=f=4050,equalizer=f=1810:t=q:w=1:g=2.7,acompressor=threshold=0.07:ratio=4:attack=4:release=65' +
          (remote ? ',aecho=0.94:0.74:136:0.21' : '')
        : 'highpass=f=95,lowpass=f=11300';
  const speed = Math.max(1, Math.min(1.19, seconds / (id.startsWith('film4_') ? 4.65 : 5.25)));
  // A short keyed burst precedes inter-ship traffic. The onboard voice stays dry.
  const voice =
    '[0:a]' + treatment + ',atempo=' + speed + ',loudnorm=I=-17:TP=-2:LRA=8,aresample=32000,adelay=65[voice]';
  const click =
    'anoisesrc=color=pink:duration=0.055:sample_rate=32000:seed=73,highpass=f=950,lowpass=f=3650,afade=t=out:st=0.014:d=0.041,volume=.39[click]';
  const filter = radio
    ? voice + ';' + click + ';[voice][click]amix=inputs=2:normalize=0'
    : voice.replace('[voice]', '');
  const target = out + '/' + id + '.mp3';
  run('ffmpeg', [
    '-v',
    'error',
    '-y',
    '-i',
    file,
    '-filter_complex',
    filter + ',asetpts=N/SR/TB',
    '-ar',
    '32000',
    '-ac',
    '1',
    '-map_metadata',
    '-1',
    '-codec:a',
    'libmp3lame',
    '-b:a',
    // Mono speech mixes. Keep existing approved 80 kbps takes until their next revision.
    '64k',
    target,
  ]);
  const ms = duration(target);
  if (!Number.isFinite(ms) || ms < 400 || ms > 12000) throw Error('Review ' + id);
  bank[id] = [key, ms];
  console.log(id, ms);
}
writeFileSync(
  'src/config/story/recordings.ts',
  "// Generated by scripts/renderVoices.ts. Take fingerprint and encoded milliseconds.\nimport type {Line} from './chapters';\nexport const recordings=" +
    JSON.stringify(bank) +
    ' as const satisfies Record<Line,readonly [string,number]>;\n'
);
run('bunx', ['prettier', '--write', 'src/config/story/recordings.ts']);
