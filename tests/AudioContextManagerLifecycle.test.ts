import { describe, expect, mock, test, spyOn } from 'bun:test';
import { AudioManager } from '../src/systems/AudioManager';
import { AudioContextManager } from '../src/systems/audio/AudioContextManager';

function deferred(): { promise: Promise<void>; resolve: () => void; reject: () => void } {
  let resolvePromise = (): void => {};
  let rejectPromise = (): void => {};
  const promise = new Promise<void>((resolve, reject) => {
    resolvePromise = resolve;
    rejectPromise = () => reject(new Error('transition rejected'));
  });
  return { promise, resolve: resolvePromise, reject: rejectPromise };
}

async function flushTransitions(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

type AudioHost = Pick<AudioContext, 'state'> & Partial<Pick<AudioContext, 'suspend' | 'resume' | 'close'>>;

/** Supply the browser boundary only for the synchronous initialization call. */
function initialize(host: AudioHost, manager = new AudioContextManager()) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'window');
  class Context {
    destination = {};
    get state() {
      return host.state;
    }
    resume = host.resume;
    suspend = host.suspend;
    close = host.close;
    createGain() {
      return { gain: { value: 0 }, connect: mock() };
    }
    createBiquadFilter() {
      return { type: 'lowpass', frequency: { value: 0 }, connect: mock() };
    }
    createDynamicsCompressor() {
      const param = { value: 0 };
      return { threshold: param, knee: param, ratio: param, attack: param, release: param, connect: mock() };
    }
  }
  try {
    Object.defineProperty(globalThis, 'window', { configurable: true, value: { AudioContext: Context } });
    manager.init();
    expect(manager.getCtx()).not.toBeNull();
    return manager;
  } finally {
    if (previous) Object.defineProperty(globalThis, 'window', previous);
    else Reflect.deleteProperty(globalThis, 'window');
  }
}

describe('AudioContextManager lifecycle control', () => {
  test('an initially hidden page suspends a delayed WebKit auto-start', async () => {
    let state: AudioContextState = 'suspended';
    const manager = new AudioContextManager();
    manager.suspend();
    initialize(
      {
        get state() {
          return state;
        },
        async suspend() {
          state = 'suspended';
        },
      },
      manager
    );
    await flushTransitions();
    const context = manager.getCtx()!;
    state = 'running';
    context.onstatechange?.(new Event('statechange'));
    await flushTransitions();
    expect(manager.getState()).toBe('suspended');
    manager.resetNodes();
    expect(context.onstatechange).toBeNull();
  });

  test('repeated requests leave an already settled context alone', async () => {
    let state: AudioContextState = 'running';
    const resume = mock(async () => {
      state = 'running';
    });
    const suspend = mock(async () => {
      state = 'suspended';
    });
    const manager = initialize({
      get state() {
        return state;
      },
      resume,
      suspend,
    });
    manager.resume();
    manager.resume();
    await flushTransitions();
    expect(resume).not.toHaveBeenCalled();
    manager.suspend();
    await flushTransitions();
    manager.suspend();
    await flushTransitions();
    expect(suspend).toHaveBeenCalledTimes(1);
  });

  test('serializes suspend and resume transitions', async () => {
    const suspend = mock(() => Promise.resolve());
    const resume = mock(() => Promise.resolve());
    let state: AudioContextState = 'running';
    const context = {
      get state() {
        return state;
      },
      suspend: () => {
        state = 'suspended';
        return suspend();
      },
      resume: () => {
        state = 'running';
        return resume();
      },
    } satisfies AudioHost;
    const manager = initialize(context);

    manager.suspend();
    await Promise.resolve();
    await Promise.resolve();
    manager.resume();
    await Promise.resolve();
    await Promise.resolve();

    expect(suspend).toHaveBeenCalledTimes(1);
    expect(resume).toHaveBeenCalledTimes(1);
  });

  test('converges on the latest state while suspend and resume are pending', async () => {
    const firstSuspend = deferred();
    const pendingResume = deferred();
    const finalSuspend = deferred();
    let state: AudioContextState = 'running';
    let suspendCalls = 0;
    const suspend = mock(() => {
      const transition = suspendCalls++ === 0 ? firstSuspend : finalSuspend;
      return transition.promise.then(() => {
        state = 'suspended';
      });
    });
    const resume = mock(() =>
      pendingResume.promise.then(() => {
        state = 'running';
      })
    );
    const context = {
      get state() {
        return state;
      },
      suspend,
      resume,
    } satisfies AudioHost;
    const manager = initialize(context);

    manager.suspend();
    await flushTransitions();
    manager.resume();
    expect(suspend).toHaveBeenCalledTimes(1);
    expect(resume).not.toHaveBeenCalled();

    firstSuspend.resolve();
    await flushTransitions();
    expect(resume).toHaveBeenCalledTimes(1);

    manager.suspend();
    pendingResume.resolve();
    await flushTransitions();
    expect(suspend).toHaveBeenCalledTimes(2);

    finalSuspend.resolve();
    await flushTransitions();
    expect(manager.getState()).toBe('suspended');
    expect(suspend).toHaveBeenCalledTimes(2);
    expect(resume).toHaveBeenCalledTimes(1);
  });

  test('suspends a context created after suspension was requested', async () => {
    let state: AudioContextState = 'running';
    const suspend = mock(async () => {
      state = 'suspended';
    });
    const manager = new AudioContextManager();
    manager.suspend();
    await flushTransitions();
    initialize(
      {
        get state() {
          return state;
        },
        suspend,
      },
      manager
    );
    await flushTransitions();
    expect(suspend).toHaveBeenCalledTimes(1);
    expect(manager.getState()).toBe('suspended');
  });

  test('recovers after a rejected transition', async () => {
    const rejectedSuspend = deferred();
    const successfulSuspend = deferred();
    let state: AudioContextState = 'running';
    let suspendCalls = 0;
    const suspend = mock(() => {
      const transition = suspendCalls++ === 0 ? rejectedSuspend : successfulSuspend;
      return transition.promise.then(() => {
        state = 'suspended';
      });
    });
    const context = {
      get state() {
        return state;
      },
      suspend,
    } satisfies AudioHost;
    const manager = initialize(context);

    manager.suspend();
    await flushTransitions();
    rejectedSuspend.reject();
    await flushTransitions();

    manager.suspend();
    await flushTransitions();
    expect(suspend).toHaveBeenCalledTimes(2);

    successfulSuspend.resolve();
    await flushTransitions();
    expect(manager.getState()).toBe('suspended');
  });

  test('invokes policy recovery synchronously from a user gesture', () => {
    const pendingResume = deferred();
    const resume = mock(() => pendingResume.promise);
    const manager = initialize({
      state: 'suspended',
      resume,
    });

    manager.resumeFromUserGesture();

    expect(resume).toHaveBeenCalledTimes(1);
  });

  test('deduplicates a pending gesture resume and retries after rejection', async () => {
    const firstResume = deferred();
    const secondResume = deferred();
    let state: AudioContextState = 'suspended';
    let resumeCalls = 0;
    const resume = mock(() => {
      const transition = resumeCalls++ === 0 ? firstResume : secondResume;
      return transition.promise.then(() => {
        state = 'running';
      });
    });
    const manager = initialize({
      get state() {
        return state;
      },
      resume,
    });

    manager.resumeFromUserGesture();
    manager.resumeFromUserGesture();
    expect(resume).toHaveBeenCalledTimes(1);

    firstResume.reject();
    await flushTransitions();
    manager.resumeFromUserGesture();
    expect(resume).toHaveBeenCalledTimes(2);

    secondResume.resolve();
    await flushTransitions();
  });

  test('does not recover while application suspension is requested', async () => {
    const resume = mock(() => Promise.resolve());
    const manager = initialize({
      state: 'suspended',
      resume,
    });

    manager.suspend();
    await flushTransitions();
    manager.resumeFromUserGesture();

    expect(resume).not.toHaveBeenCalled();
  });

  test('reapplies a pause requested while gesture resume is pending', async () => {
    const pendingResume = deferred();
    let state: AudioContextState = 'suspended';
    const resume = mock(() =>
      pendingResume.promise.then(() => {
        state = 'running';
      })
    );
    const suspend = mock(async () => {
      state = 'suspended';
    });
    const manager = initialize({
      get state() {
        return state;
      },
      resume,
      suspend,
    });

    manager.resumeFromUserGesture();
    manager.suspend();
    pendingResume.resolve();
    await flushTransitions();
    await flushTransitions();

    expect(resume).toHaveBeenCalledTimes(1);
    expect(suspend).toHaveBeenCalledTimes(1);
    expect(manager.getState()).toBe('suspended');
  });

  test('absorbs a pending transition rejection after destroy', async () => {
    const pendingSuspend = deferred();
    const close = mock(() => Promise.reject(new Error('close rejected')));
    const context = {
      state: 'running',
      suspend: () => pendingSuspend.promise,
      close,
    } satisfies AudioHost;
    const manager = initialize(context);

    manager.suspend();
    await flushTransitions();
    manager.destroy();
    pendingSuspend.reject();
    await flushTransitions();

    expect(manager.getState()).toBeNull();
    expect(close).toHaveBeenCalledTimes(1);
  });

  test('does not let scheduling resume audio while any pause reason remains', () => {
    const suspend = spyOn(AudioContextManager.prototype, 'suspend').mockImplementation(() => {});
    const resume = spyOn(AudioContextManager.prototype, 'resume').mockImplementation(() => {});
    const ready = spyOn(AudioContextManager.prototype, 'ensureContext').mockReturnValue(true);
    try {
      const manager = new AudioManager();
      manager.setPaused('gameplay', true);
      manager.setPaused('visibility', true);
      suspend.mockClear();
      manager.setMusicIntensity(0.6);
      expect(suspend).toHaveBeenCalledTimes(1);
      manager.setPaused('visibility', false);
      expect(resume).not.toHaveBeenCalled();
      expect(manager.getPauseReasons()).toEqual(['gameplay']);
      manager.setPaused('gameplay', false);
      expect(resume).toHaveBeenCalledTimes(1);
    } finally {
      suspend.mockRestore();
      resume.mockRestore();
      ready.mockRestore();
    }
  });

  test('only delegates gesture recovery when no pause reason remains', () => {
    const recover = spyOn(AudioContextManager.prototype, 'resumeFromUserGesture').mockImplementation(() => {});
    try {
      const manager = new AudioManager();
      manager.setPaused('gameplay', true);
      manager.setPaused('visibility', true);
      manager.resumeFromUserGesture();
      manager.setPaused('gameplay', false);
      manager.resumeFromUserGesture();
      expect(recover).not.toHaveBeenCalled();
      manager.setPaused('visibility', false);
      manager.playUi();
      expect(recover).toHaveBeenCalledTimes(1);
    } finally {
      recover.mockRestore();
    }
  });
});
