import { expect, test } from 'bun:test';
import { frameTiming, summarizeFrames } from '../src/browserHarness/frameTiming';
import { residency } from '../src/browserHarness/residency';
import { plan } from '../scripts/perf/benchmark';
import { compare, type Report } from '../scripts/perf/report';
import { delta } from '../scripts/perf/routes';

const frame = (gapMs: number) => ({ gapMs, cpuMs: 3, draws: 12, compiles: 0, uploads: 0 });
test('ordered intervals keep first-use stalls and repeated late runs even when p99 hides the worst', () => {
  const trace = [frame(0), ...Array.from({ length: 100 }, () => frame(16))];
  trace[20] = { ...frame(200), compiles: 2, uploads: 3 };
  trace[55] = frame(20);
  trace[56] = frame(21);
  trace[57] = frame(32);
  const result = summarizeFrames(trace, 1000 / 60);
  expect(result).toMatchObject({
    intervals: 100,
    p95Ms: 16,
    p99Ms: 32,
    maxFrameMs: 200,
    lateFrames: 3,
    longestLate: 2,
    verySlowFrames: 1,
    worstFrame: 20,
    totalDrawCalls: 1212,
  });
  expect(result.aroundWorst[2]).toMatchObject({ gapMs: 200, compiles: 2, uploads: 3 });
  expect(summarizeFrames(trace, 1000 / 120).longestLate).toBe(100);
  expect(summarizeFrames([frame(0)], 1000 / 60)).toMatchObject({ intervals: 0, p99Ms: 0, worstFrame: null });
});

test('WebGL 1 queries are asynchronous, discard disjoint results and reset pending work', () => {
  let ready = false,
    disjoint = false,
    reads = 0,
    deletes = 0;
  const ext = {
    QUERY_RESULT_AVAILABLE_EXT: 1,
    QUERY_RESULT_EXT: 2,
    createQueryEXT: () => ({}),
    beginQueryEXT: () => {},
    endQueryEXT: () => {},
    deleteQueryEXT: () => deletes++,
    getQueryObjectEXT: (_query: unknown, key: number) => {
      if (key === 1) return ready;
      reads++;
      return 2500000;
    },
  };
  const gl = {
    getExtension: (name: string) => (name === 'EXT_disjoint_timer_query' ? ext : null),
    getParameter: () => disjoint,
    texImage2D: () => {},
  } as unknown as WebGLRenderingContext;
  const clock = frameTiming(gl);
  function run() {
    for (let i = 0; i < 8; i++) {
      clock.begin();
      clock.end(5, 0);
    }
  }
  run();
  run();
  ready = disjoint = true;
  run();
  expect(reads).toBe(0);
  expect(clock.read().gpuP95Ms).toBeNull();
  disjoint = false;
  run();
  expect(clock.read()).toMatchObject({
    gpuP95Ms: 2.5,
    gpuSamples: 1,
    gpuDisjoints: 1,
    gpuTrace: [{ frame: 16, ms: 2.5, uploads: 0 }],
  });
  clock.reset(60);
  expect(deletes).toBe(3);
  expect(clock.read()).toMatchObject({ frames: 0, gpuSamples: 0, gpuP95Ms: null, gpuDisjoints: 0, gpuTrace: [] });
  clock.reset(60, true);
  ready = false;
  clock.begin();
  gl.texImage2D(0, 0, 0, 1, 1, 0, 0, 0, null);
  clock.end(5, 0);
  clock.begin();
  clock.end(5, 0);
  ready = true;
  clock.begin();
  clock.end(5, 0);
  expect(clock.read().gpuTrace).toEqual([{ frame: 0, ms: 2.5, uploads: 1 }]);
});

test('resident GPU comparisons opt in to an exact 4K Ultra workload', () => {
  const args = ['--scope', 'resident', '--large', '--quality', 'ultra'];
  expect(plan(args).settings.scopes).toEqual(['resident']);
  expect(plan([]).settings.scopes).not.toContain('resident');
  expect(() => plan(['--scope', 'resident'])).toThrow('Resident');
  expect(() => plan([...args, '--dpr', '1'])).toThrow('Resident');
});

test('residency deduplicates live WebGL handles, counts POT mip tails, color and depth once, and ignores deleted objects', () => {
  const gl = { RGBA: 6408, RGB: 6407, DEPTH_COMPONENT16: 33189 } as WebGLRenderingContext;
  const image = {
    pixels: { width: 4, height: 2 },
    webGLTexture: {},
    width: 4,
    height: 2,
    isMipmap: () => true,
    isRenderTexture: false,
    format: gl.RGBA,
  };
  const target = { ...image, webGLTexture: {}, width: 3, isRenderTexture: true };
  const resources = residency(
    gl,
    [image, { ...image }, { ...image, webGLTexture: null }, target],
    [
      {
        width: 3,
        height: 2,
        webGLFramebuffer: {},
        attachments: [
          { attachmentPoint: 0 },
          { attachmentPoint: 1, renderbuffer: {}, internalFormat: gl.DEPTH_COMPONENT16 },
        ],
      },
      { width: 300, height: 200, webGLFramebuffer: null, attachments: [] },
    ],
    [{ webGLBuffer: {}, dataBuffer: new ArrayBuffer(16) }]
  );
  expect(resources).toEqual({
    textures: 2,
    textureBytes: 68,
    targetTextures: 1,
    targetTextureBytes: 24,
    framebuffers: 1,
    renderbufferBytes: 12,
    decodedBytes: 32,
    sources: 1,
    buffers: 1,
    bufferBytes: 16,
    estimatedBytes: 96,
  });
  const landed = {
    ...resources,
    textureKeys: 1,
    surface: {},
    heapBytes: 100,
    backingBytes: 12,
    nodes: 3,
    jsEventListeners: 2,
  };
  const returned = { ...landed, heapBytes: 85, estimatedBytes: 44, textures: 1 };
  expect(delta(landed, returned)).toMatchObject({ heapBytes: -15, estimatedBytes: -52, textures: -1 });
  expect(delta(returned, { ...returned, nodes: 4 })).toMatchObject({ heapBytes: 0, estimatedBytes: 0, nodes: 1 });
});

test('matched reports compare late shares rather than raw counts and reject different profiles or incomplete routes', () => {
  const settings = plan(['--scope', 'combat']).settings;
  const report = (gaps: number[]): Report => {
    const stats = {
      ...summarizeFrames([frame(0), ...gaps.map(frame)], 1000 / 60),
      shaderCompiles: 0,
      gpuP95Ms: null,
      uploads: 0,
      gpuSamples: 0,
    };
    const run = {
      route: 'combat',
      level: settings.level,
      mobile: false,
      stats,
      after: {
        resources: { estimatedBytes: 500 },
        runtimePerformance: { pressureLevel: 1 },
        canvas: { backingScale: 1 },
      },
    } as Report['runs'][number];
    return { settings, label: 'sample', complete: true, chromium: '1', gpu: 'device', runs: [run] };
  };
  const a = report([16, 35]),
    b = report([16, 16, 16, 25]);
  expect(compare(a, b)[0]).toMatchObject({ worst: -10, 'late pp': -25, 'GPU p95': null });
  expect(() => compare(a, { ...b, complete: false })).toThrow();
  expect(() => compare(a, { ...b, settings: { ...settings, hz: 120 } })).toThrow();
  expect(() => compare(a, { ...b, runs: [] })).toThrow();
  const fixed = (time: number): Report => ({
    ...a,
    runs: [
      {
        ...a.runs[0],
        route: 'dissolve',
        pose: { x: 5100, hour: 12.5, time, turn: 0, storm: 0, returning: false },
        mobile: false,
        crossings: [],
      },
    ],
  });
  expect(() => compare(fixed(8), fixed(0))).toThrow();
  expect(() => plan(['--cycles', '1'])).toThrow();
  expect(() => plan(['--scope', 'typo'])).toThrow();
});
