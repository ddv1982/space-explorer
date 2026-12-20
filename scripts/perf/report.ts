/// <reference types="bun" />

import { readFile } from 'node:fs/promises';
import { isDeepStrictEqual } from 'node:util';
import type { plan } from './benchmark';
import type { memory, play, resident } from './routes';

type Run = Awaited<ReturnType<typeof play>> | Awaited<ReturnType<typeof resident>>[number];
export interface Report {
  label: string;
  settings: ReturnType<typeof plan>['settings'];
  chromium: string;
  gpu: string | null;
  complete: boolean;
  runs: Run[];
  memory?: Awaited<ReturnType<typeof memory>>;
}

const id = (r: Run) => `${r.mobile ? 'mobile' : 'desktop'} ${r.route} L${r.level}`;
const pose = (r: Run) => ('pose' in r ? r.pose : null);
const round = (n: number) => Math.round(n * 100) / 100;
const mib = (bytes: number) => round(bytes / 1048576);
const late = ({ stats }: Run) => (stats.lateFrames * 100) / stats.intervals;

export function compare(before: Report, after: Report) {
  if (
    !before.complete ||
    !after.complete ||
    before.chromium !== after.chromium ||
    before.gpu !== after.gpu ||
    !isDeepStrictEqual(before.settings, after.settings) ||
    !isDeepStrictEqual(before.runs.map(id), after.runs.map(id)) ||
    !isDeepStrictEqual(before.runs.map(pose), after.runs.map(pose)) ||
    !!before.memory !== !!after.memory
  )
    throw Error('Need complete runs with matching routes, settings, browser and renderer');
  return after.runs.map((r, i) => {
    const b = before.runs[i],
      x = b.stats,
      y = r.stats;
    return {
      route: id(r),
      p95: round(y.p95Ms - x.p95Ms),
      p99: round(y.p99Ms - x.p99Ms),
      worst: round(y.maxFrameMs - x.maxFrameMs),
      'late pp': round(late(r) - late(b)),
      'p95 draws': y.p95DrawCalls - x.p95DrawCalls,
      compiles: y.shaderCompiles - x.shaderCompiles,
      'CPU p95': round(y.cpuP95Ms - x.cpuP95Ms),
      'GPU p95': y.gpuP95Ms === null || x.gpuP95Ms === null ? null : round(y.gpuP95Ms - x.gpuP95Ms),
      'GL MiB': mib(r.after.resources.estimatedBytes - b.after.resources.estimatedBytes),
      pressure: r.after.runtimePerformance.pressureLevel - b.after.runtimePerformance.pressureLevel,
      scale: round(r.after.canvas.backingScale - b.after.canvas.backingScale),
    };
  });
}

export function printReport(report: Report) {
  if (!report.complete) throw Error('Benchmark did not finish');
  const { settings, gpu, runs, memory } = report;
  console.log(
    `${report.label}, Chromium ${report.chromium}, ${gpu ?? 'renderer unknown'}, ${settings.quality}, seed ${settings.seed}, CPU x${settings.throttle}`
  );
  if (!gpu || /swiftshader|llvmpipe|software/i.test(gpu))
    console.warn('Hardware GPU unconfirmed. Do not use for hardware timing claims.');
  if (runs.length) {
    console.log(
      `POST_RENDER gaps in ms (nearest rank), late > 120% of ${settings.hz} Hz budget. GL MiB estimates include color targets and renderbuffers.`
    );
    console.table(
      runs.map((r) => {
        const {
          stats: s,
          after: { canvas, resources, runtimePerformance },
        } = r;
        return {
          route: id(r),
          n: s.intervals,
          p50: s.p50Ms,
          p95: s.p95Ms,
          p99: s.p99Ms,
          worst: s.maxFrameMs,
          late: s.lateFrames,
          'late %': round(late(r)),
          streak: s.longestLate,
          'CPU p95': s.cpuP95Ms,
          'GPU p95': s.gpuP95Ms ?? 'n/a',
          'GPU n/disjoint': `${s.gpuSamples}/${s.gpuDisjoints ?? 'n/a'}`,
          'draws p95/max': `${s.p95DrawCalls}/${s.maxDrawCalls}`,
          compiles: s.shaderCompiles,
          uploads: s.uploads,
          textures: resources.textures,
          'sources MiB': mib(resources.decodedBytes),
          'GL MiB': mib(resources.estimatedBytes),
          pressure: runtimePerformance.pressureLevel,
          backing: `${canvas.backingWidth}x${canvas.backingHeight}`,
        };
      })
    );
  }
  if (memory) {
    console.log('Post-GC, MiB. Cleanup: returned minus landed. Growth: final minus first return.');
    console.table(
      memory.visits.map(({ landed, returned, cleanup, retained }, i) => ({
        visit: i + 1,
        'landed GL': mib(landed.estimatedBytes),
        'returned GL': mib(returned.estimatedBytes),
        'cleanup GL': mib(cleanup.estimatedBytes),
        'retained GL': mib(retained.estimatedBytes),
        'returned heap': mib(returned.heapBytes),
        'returned sources': mib(returned.decodedBytes),
        'cleanup heap': mib(cleanup.heapBytes),
        'retained heap': mib(retained.heapBytes),
        textures: returned.textures,
        nodes: returned.nodes,
        listeners: returned.jsEventListeners,
      }))
    );
    console.log('Growth (bytes and counts)', memory.growth);
  }
}

if (import.meta.main) {
  const paths = process.argv.slice(2);
  if (!paths.length || paths.length > 2) throw Error('Expected [before.json] after.json');
  const reports: Report[] = await Promise.all(paths.map(async (path) => JSON.parse(await readFile(path, 'utf8'))));
  for (const report of reports) printReport(report);
  if (reports.length === 2) {
    const [before, after] = reports;
    const changes = compare(before, after);
    console.log('After minus before (ms, percentage points, counts, MiB and scale)');
    if (changes.length) console.table(changes);
    if (before.memory && after.memory) console.table({ before: before.memory.growth, after: after.memory.growth });
  }
}
