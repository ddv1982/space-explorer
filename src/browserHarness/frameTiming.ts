// Phaser uses WebGL 1, whose queries live on the extension rather than on the context.
function gpuClock(gl: WebGLRenderingContext) {
  const gl2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext ? gl : null;
  const ext = gl.getExtension(gl2 ? 'EXT_disjoint_timer_query_webgl2' : 'EXT_disjoint_timer_query');
  if (!ext) return null;
  return {
    create: (): WebGLQuery | null => (gl2 ? gl2.createQuery() : ext.createQueryEXT()),
    begin: (q: WebGLQuery) =>
      gl2 ? gl2.beginQuery(ext.TIME_ELAPSED_EXT, q) : ext.beginQueryEXT(ext.TIME_ELAPSED_EXT, q),
    end: () => (gl2 ? gl2.endQuery(ext.TIME_ELAPSED_EXT) : ext.endQueryEXT(ext.TIME_ELAPSED_EXT)),
    remove: (q: WebGLQuery) => (gl2 ? gl2.deleteQuery(q) : ext.deleteQueryEXT(q)),
    available: (q: WebGLQuery) =>
      gl2
        ? gl2.getQueryParameter(q, gl2.QUERY_RESULT_AVAILABLE)
        : ext.getQueryObjectEXT(q, ext.QUERY_RESULT_AVAILABLE_EXT),
    result: (q: WebGLQuery) =>
      gl2 ? gl2.getQueryParameter(q, gl2.QUERY_RESULT) : ext.getQueryObjectEXT(q, ext.QUERY_RESULT_EXT),
    disjoint: () => gl.getParameter(ext.GPU_DISJOINT_EXT),
  };
}

const rounded = (n: number) => Math.round(n * 100) / 100;
const sort = (a: number, b: number) => a - b;
const quantile = (values: number[], p: number) => rounded(values[Math.ceil(values.length * p) - 1] ?? 0);

interface Frame {
  gapMs: number;
  cpuMs: number;
  draws: number;
  compiles: number;
  uploads: number;
}

/** POST_RENDER intervals, not display presentation times. Keep real stalls in nearest-rank percentiles. */
export function summarizeFrames(frames: readonly Frame[], target: number) {
  const gaps = frames.slice(1).map((f) => f.gapMs);
  let longestLate = 0,
    streak = 0,
    lateFrames = 0,
    worst = 0;
  for (const [i, gap] of gaps.entries()) {
    if (gap > gaps[worst]) worst = i;
    if (gap > target * 1.2) {
      lateFrames++;
      longestLate = Math.max(longestLate, ++streak);
    } else streak = 0;
  }
  const elapsed = gaps.reduce((a, b) => a + b, 0);
  const shortfall = Math.round(elapsed / target) - gaps.length;
  const stalls = gaps.reduce((sum, gap) => sum + Math.max(0, Math.round(gap / target) - 1), 0);
  gaps.sort(sort);
  const draws = frames.map((f) => f.draws).sort(sort);
  return {
    frames: frames.length,
    intervals: gaps.length,
    elapsedMs: rounded(elapsed),
    meanMs: rounded(elapsed / Math.max(1, gaps.length)),
    p50Ms: quantile(gaps, 0.5),
    p95Ms: quantile(gaps, 0.95),
    p99Ms: quantile(gaps, 0.99),
    maxFrameMs: quantile(gaps, 1),
    missed: Math.max(shortfall, stalls),
    lateThresholdMs: rounded(target * 1.2),
    lateFrames,
    longestLate,
    slowFrames: gaps.filter((ms) => ms > 20).length,
    verySlowFrames: gaps.filter((ms) => ms > 33).length,
    cpuP95Ms: quantile(frames.map((f) => f.cpuMs).sort(sort), 0.95),
    p95DrawCalls: quantile(draws, 0.95),
    maxDrawCalls: quantile(draws, 1),
    totalDrawCalls: draws.reduce((a, b) => a + b, 0),
    worstFrame: gaps.length ? worst + 1 : null,
    aroundWorst: frames
      .slice(Math.max(0, worst - 1), worst + 4)
      .map((f) => ({ ...f, gapMs: rounded(f.gapMs), cpuMs: rounded(f.cpuMs) })),
  };
}

/** Browser timings for local profiling only. Never force a GPU sync. */
export function frameTiming(gl: WebGLRenderingContext) {
  const gpu = gpuClock(gl);
  const frames: Frame[] = [];
  const samples: { frame: number; ms: number }[] = [];
  let start = 0,
    previous = 0,
    target = 1000 / 60,
    uploads = 0,
    previousUploads = 0;
  let pending: WebGLQuery | null = null,
    submitted = 0,
    disjoints = 0,
    stride = 8,
    recording = false;
  const upload = gl.texImage2D;
  const sub = gl.texSubImage2D;
  gl.texSubImage2D = function (...args: Parameters<typeof sub>) {
    uploads++;
    sub.apply(gl, args);
  } as typeof sub;
  gl.texImage2D = function (...args: Parameters<typeof upload>) {
    uploads++;
    upload.apply(gl, args);
  } as typeof upload;
  return {
    reset(hz: number, everyFrame = false) {
      target = 1000 / hz;
      stride = everyFrame ? 1 : 8;
      disjoints = 0;
      frames.length = samples.length = 0;
      start = previous = uploads = previousUploads = 0;
      if (recording) gpu?.end();
      recording = false;
      if (pending) gpu?.remove(pending);
      pending = null;
    },
    begin() {
      start = performance.now();
      if (!gpu || frames.length % stride) return;
      if (pending) {
        if (!gpu.available(pending)) return;
        if (gpu.disjoint()) disjoints++;
        else samples.push({ frame: submitted, ms: rounded(gpu.result(pending) / 1e6) });
        gpu.remove(pending);
      }
      pending = gpu.create();
      if (pending) {
        submitted = frames.length;
        gpu.disjoint();
        gpu.begin(pending);
        recording = true;
      }
    },
    end(draws: number, compiles: number) {
      if (recording) {
        gpu?.end();
        recording = false;
      }
      const now = performance.now();
      frames.push({
        gapMs: frames.length ? now - previous : 0,
        cpuMs: start ? now - start : 0,
        draws,
        compiles,
        uploads: uploads - previousUploads,
      });
      previousUploads = uploads;
      previous = now;
    },
    read() {
      const costs = samples.map((s) => s.ms).sort(sort);
      return {
        ...summarizeFrames(frames, target),
        gpuSamples: samples.length,
        gpuP95Ms: costs.length ? quantile(costs, 0.95) : null,
        gpuDisjoints: disjoints,
        gpuTrace: samples.map(({ frame, ms }) => ({ frame, ms, uploads: frames[frame].uploads })),
        uploads,
      };
    },
  };
}
