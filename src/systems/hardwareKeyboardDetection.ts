/**
 * Session-scoped hardware keyboard detection for touch devices.
 *
 * Browsers expose no API for "hardware keyboard attached" and pointer media
 * queries never reflect keyboards, but on-screen keyboards only emit key events
 * into focused text inputs. This game has no text inputs, so any window keydown
 * is proof that a hardware keyboard is in use.
 */

function firstKey() {
  let seen = false;
  const handlers = new Set<() => void>();
  return {
    seen: () => seen,
    notify() {
      seen = true;
      const pending = [...handlers];
      handlers.clear();
      pending.forEach((handler) => handler());
    },
    subscribe(handler: () => void) {
      if (seen) handler();
      else handlers.add(handler);
      return () => handlers.delete(handler);
    },
    reset() {
      seen = false;
      handlers.clear();
    },
  };
}

const hints = firstKey();
const steering = firstKey();
let session: AbortController | null = null;

export function initHardwareKeyboardDetection(target: EventTarget, showKeyHints?: () => void): void {
  if (session) return;
  session = new AbortController();
  const { signal } = session;
  // A menu can consume the first key. Only a key that bubbles may take over steering.
  if (showKeyHints) hints.subscribe(showKeyHints);
  target.addEventListener('keydown', hints.notify, { capture: true, once: true, signal });
  target.addEventListener('keydown', steering.notify, { once: true, signal });
}

export function shouldShowTouchHints(touch: boolean): boolean {
  return touch && !hints.seen();
}

export const onKeyboardHints = hints.subscribe;
export const isHardwareKeyboardDetected = steering.seen;
export const onHardwareKeyboardDetected = steering.subscribe;

export function resetHardwareKeyboardDetection(): void {
  session?.abort();
  session = null;
  hints.reset();
  steering.reset();
}
