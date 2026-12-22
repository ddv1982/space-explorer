import type { Page } from '@playwright/test';

export async function delivery(page: Page) {
  return page.evaluate(() => {
    const resources = ['navigation', 'resource'].flatMap((type) =>
      (performance.getEntriesByType(type) as PerformanceResourceTiming[])
        .filter((entry) => entry.name.startsWith(location.origin + '/'))
        .map(({ name, encodedBodySize, decodedBodySize, transferSize, startTime, responseEnd }) => ({
          path: new URL(name).pathname,
          encodedBodySize,
          decodedBodySize,
          transferSize,
          startTime,
          responseEnd,
        }))
    );
    const sum = (key: 'encodedBodySize' | 'decodedBodySize' | 'transferSize') =>
      resources.reduce((n, entry) => n + entry[key], 0);
    return {
      ms: Math.round(performance.now()),
      firstPaintMs: performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? null,
      requests: resources.length,
      encoded: sum('encodedBodySize'),
      decoded: sum('decodedBodySize'),
      transferred: sum('transferSize'),
      resources,
    };
  });
}

export function checkDelivery(deck: Awaited<ReturnType<typeof delivery>>, flight: typeof deck) {
  const mib = 1024 * 1024;
  if (!deck.encoded || deck.requests > 40 || deck.encoded > 3.25 * mib)
    throw Error(`Command Deck: ${deck.requests} requests, ${deck.encoded} encoded bytes`);
  // The approach is random (a horizon adds 0.43 MiB) and the opening film's code may start before Skip is
  // pressed (0.19 MiB). Together they reach 4.59 MiB.
  // The song streams while it plays and only counts here once it is complete, so a slow machine would fail.
  const encoded = flight.resources.reduce(
    (sum, { path, encodedBodySize }) => sum + (path.includes('/music/') ? 0 : encodedBodySize),
    0
  );
  if (encoded <= deck.encoded || encoded > 4.65 * mib) throw Error(`First flight: ${encoded} encoded bytes`);
  if (deck.resources.some(({ path }) => /\/(?:music\/|shipyard\/scout|planets\/ice-plane|hd\/)/.test(path)))
    throw Error('Command Deck downloaded off-route content');
}
