/** Browser timings for local profiling only. Never force a GPU sync. */
export function frameTiming(gl: WebGLRenderingContext) {
  const gpu = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext ? gl : null;
  const timer = gpu?.getExtension('EXT_disjoint_timer_query_webgl2');
  const gaps: number[] = [],
    cpu: number[] = [],
    samples: number[] = [];
  let start = 0,
    previous = 0,
    target = 1000 / 60,
    uploads = 0,
    frame = 0;
  let pending: WebGLQuery | null = null,
    recording = false;
  const upload = gl.texImage2D;
  gl.texImage2D = function (...args: Parameters<typeof upload>) {
    uploads++;
    upload.apply(gl, args);
  } as typeof upload;
  const rounded = (n: number) => Math.round(n * 100) / 100;
  const quantile = (values: number[], p: number) => rounded(values[Math.floor(values.length * p)] ?? 0);
  const sort = (a: number, b: number) => a - b;
  return {
    reset(hz: number) {
      target = 1000 / hz;
      gaps.length = cpu.length = samples.length = 0;
      start = previous = uploads = frame = 0;
      if (recording) gpu?.endQuery(timer.TIME_ELAPSED_EXT);
      recording = false;
      if (pending) gpu?.deleteQuery(pending);
      pending = null;
    },
    begin() {
      start = performance.now();
      if (!gpu || !timer || frame++ % 8) return;
      if (pending) {
        if (!gpu.getQueryParameter(pending, gpu.QUERY_RESULT_AVAILABLE)) return;
        if (!gpu.getParameter(timer.GPU_DISJOINT_EXT))
          samples.push(gpu.getQueryParameter(pending, gpu.QUERY_RESULT) / 1e6);
        gpu.deleteQuery(pending);
      }
      pending = gpu.createQuery();
      if (pending) {
        gpu.getParameter(timer.GPU_DISJOINT_EXT);
        gpu.beginQuery(timer.TIME_ELAPSED_EXT, pending);
        recording = true;
      }
    },
    end() {
      if (recording) {
        gpu?.endQuery(timer.TIME_ELAPSED_EXT);
        recording = false;
      }
      const now = performance.now();
      if (start) cpu.push(now - start);
      if (previous) gaps.push(now - previous);
      previous = now;
    },
    read() {
      gaps.sort(sort);
      cpu.sort(sort);
      samples.sort(sort);
      const elapsed = gaps.reduce((a, b) => a + b, 0);
      const shortfall = Math.round(elapsed / target) - gaps.length;
      const stalls = gaps.reduce((sum, gap) => sum + Math.max(0, Math.round(gap / target) - 1), 0);
      return {
        meanMs: rounded(elapsed / Math.max(1, gaps.length)),
        p95Ms: quantile(gaps, 0.95),
        p99Ms: quantile(gaps, 0.99),
        missed: Math.max(shortfall, stalls),
        cpuP95Ms: quantile(cpu, 0.95),
        gpuP95Ms: samples.length ? quantile(samples, 0.95) : null,
        uploads,
      };
    },
  };
}
