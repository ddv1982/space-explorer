// These recordings belong to one location. A late decode must never follow
// the pilot to the next scene. The procedural layers work without the files.
export async function landscapeSample(bus: GainNode, name: string, signal: AbortSignal) {
  try {
    const response = await fetch('/assets/landscape/' + name + '.mp3', { signal });
    if (response.ok) {
      const buffer = await bus.context.decodeAudioData(await response.arrayBuffer());
      if (!signal.aborted) return buffer;
    }
  } catch {
    // Offline, interrupted or unsupported media.
  }
}

export function landscapeLoop(bus: GainNode, name: string, volume = 0) {
  const request = new AbortController();
  const ctx = bus.context,
    source = ctx.createBufferSource(),
    tone = ctx.createBiquadFilter(),
    level = ctx.createGain();
  tone.frequency.value = 9000;
  level.gain.value = 0;
  source.loop = true;
  let playing = false;
  void landscapeSample(bus, name, request.signal).then((buffer) => {
    if (!buffer || request.signal.aborted || ctx.state === 'closed') return;
    source.buffer = buffer;
    source.connect(tone).connect(level).connect(bus);
    source.onended = () => level.disconnect();
    source.start(0, Math.random() * buffer.duration);
    playing = true;
    level.gain.setTargetAtTime(volume, ctx.currentTime, 0.45);
  });
  return {
    mix(gain: number, cutoff: number, rate: number) {
      volume = gain;
      const now = ctx.currentTime;
      if (playing) level.gain.setTargetAtTime(gain, now, 0.45);
      tone.frequency.setTargetAtTime(cutoff, now, name === 'shoal' ? 0.16 : 0.7);
      source.playbackRate.setTargetAtTime(rate, now, 1.3);
    },
    stop() {
      request.abort();
      if (!playing) return;
      playing = false;
      level.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
      source.stop(ctx.currentTime + 0.16);
    },
  };
}
