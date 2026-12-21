export const exhausted = new Error('Module unavailable in this tab');
const checkedDependencies = new Set<string>();

interface ImportFailure {
  url: string;
  advance(): void;
}

export async function checkScript(url: string, signal?: AbortSignal, retry = false) {
  // Only remember static dependencies, never the rotating entry URLs.
  const cache = retry || checkedDependencies.has(url) ? 'reload' : 'default';
  if (!retry) checkedDependencies.add(url);
  const response = await fetch(url, { signal, cache });
  if (!response.ok || !/^(application|text)\/javascript\s*(;|$)/i.test(response.headers.get('content-type') ?? ''))
    throw Error(url);
  await response.arrayBuffer();
}

// WebKit remembers failed imports until the tab closes. Check the entire
// response before spending another fresh module URL on a network failure.
export function moduleRequest<T>(first: () => Promise<T>, limit = Infinity) {
  let retry: ImportFailure | undefined;
  let pending: Promise<T> | undefined;
  let checking: AbortSignal | undefined;

  async function load(signal?: AbortSignal): Promise<T> {
    if (retry) {
      const { url, advance } = retry;
      checking = signal;
      await checkScript(url, signal, true);
      if (signal?.aborted) throw signal.reason;
      checking = undefined;
      advance();
      retry = undefined;
    }
    try {
      return await first();
    } catch (error) {
      // Vite can reject before the import runs (e.g. a missing stylesheet).
      const failure = error as ImportFailure | undefined;
      if (typeof failure?.advance === 'function') {
        if (--limit === 0) throw exhausted;
        retry = failure;
      }
      throw error;
    }
  }

  // A native import can't be cancelled. A returning visit can adopt its
  // result, but the outgoing visit must never mount it.
  return function request(signal?: AbortSignal): Promise<T> {
    if (checking?.aborted && pending) return pending.catch(() => request(signal));
    return (pending ??= load(signal).catch((error) => {
      checking = undefined;
      if (error !== exhausted) pending = undefined;
      throw error;
    }));
  };
}
