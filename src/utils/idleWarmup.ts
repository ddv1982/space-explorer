/** Schedule preparation between frames, including browsers without idle callbacks. */
export function idleWarmup(prepare: () => void) {
  if (typeof window === 'undefined') return;
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(prepare, { timeout: 600 });
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(prepare, 150);
  return () => window.clearTimeout(id);
}
