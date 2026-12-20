export function pacing(samples: number[]) {
  const sorted = [...samples].sort((a, b) => a - b);
  const percentile = (p: number) => sorted[Math.ceil(sorted.length * p) - 1];
  let misses = 0,
    streak = 0,
    longest = 0;
  for (const ms of samples) {
    if (ms > 20) {
      misses++;
      longest = Math.max(longest, ++streak);
    } else streak = 0;
  }
  const max = percentile(1);
  const i = samples.indexOf(max);
  return {
    frames: samples.length,
    p50: percentile(0.5),
    p95: percentile(0.95),
    p99: percentile(0.99),
    max,
    misses,
    longest,
    worstIndex: i,
    around: samples.slice(Math.max(0, i - 2), i + 3),
  };
}

// Runs in the page, so PNG decoding needs neither a native dependency nor a WebGL readback.
export async function inspect({ png, baseline }: { png: string; baseline?: string }) {
  const decode = async (source: string) => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + source;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(image, 0, 0);
    return ctx.getImageData(0, 0, image.width, image.height);
  };
  const { width, height, data } = await decode(png);
  const ref = baseline ? await decode(baseline) : undefined;
  if (ref && (ref.width !== width || ref.height !== height)) throw Error('Baseline dimensions differ');
  let chroma = 0,
    local = 0,
    referenceChroma = 0,
    referenceLocal = 0,
    black = 0,
    white = 0,
    magenta = 0,
    changed = 0,
    sum = 0,
    squares = 0,
    error = 0;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i],
      g = data[i + 1],
      b = data[i + 2];
    const y = (r * 54 + g * 183 + b * 19) / 256;
    chroma += Math.max(r, g, b) - Math.min(r, g, b);
    if (i % (4 * width) >= 4) local += Math.abs(g - data[i - 3]);
    sum += y;
    squares += y * y;
    if (Math.max(r, g, b) < 5) black++;
    if (Math.min(r, g, b) > 250) white++;
    if (r > 248 && b > 248 && g < 8) magenta++;
    if (ref) {
      referenceChroma +=
        Math.max(ref.data[i], ref.data[i + 1], ref.data[i + 2]) -
        Math.min(ref.data[i], ref.data[i + 1], ref.data[i + 2]);
      if (i % (4 * width) >= 4) referenceLocal += Math.abs(ref.data[i + 1] - ref.data[i - 3]);
      const delta = Math.max(Math.abs(r - ref.data[i]), Math.abs(g - ref.data[i + 1]), Math.abs(b - ref.data[i + 2]));
      error += delta;
      if (delta > 32) changed++;
    }
  }
  const n = width * height,
    mean = sum / n;
  const deviation = Math.sqrt(Math.max(0, squares / n - mean * mean));
  const issues: string[] = [];
  if (deviation < 3 || black / n > 0.96 || white / n > 0.96) issues.push('blank or clipped');
  if (ref && referenceChroma > 10 * n && chroma < referenceChroma * 0.75) issues.push('colour loss');
  if (ref && referenceLocal > n && local < referenceLocal * 0.7) issues.push('lost edge contrast');
  if (magenta / n > 0.002) issues.push('possible missing texture');
  return {
    width,
    height,
    mean,
    chroma: chroma / n,
    localContrast: local / n,
    deviation,
    black: black / n,
    white: white / n,
    magenta: magenta / n,
    changed: ref ? changed / n : undefined,
    meanDelta: ref ? error / n : undefined,
    issues,
  };
}
