import { rampOpen, rollStart, rollEnd, touchdown } from '@/systems/exploration/landing';
import { audioManager } from '@/systems/AudioManager';

// Short envelopes are triggered by crossing a pose in either direction.
// All sources use the effects bus and stop with the shot on a skip.
export function flightSound(ground: boolean, pickup = false) {
  const audio = audioManager.ambience();
  if (!audio) return;
  const { bus, noise } = audio,
    ctx = bus.context;
  const out = ctx.createGain();
  out.connect(bus);
  let stopped = false;
  const playing = new Set<AudioScheduledSourceNode>();
  function cue(seconds: number, from: number, to: number, gain: number, air = false, delay = 0) {
    const at = ctx.currentTime + delay;
    const source = air ? ctx.createBufferSource() : ctx.createOscillator();
    const level = ctx.createGain();
    level.gain.setValueAtTime(0, at);
    level.gain.linearRampToValueAtTime(gain, at + seconds * 0.22);
    level.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
    level.connect(out);
    if ('buffer' in source) {
      source.buffer = noise;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(from, at);
      filter.frequency.exponentialRampToValueAtTime(to, at + seconds);
      source.connect(filter).connect(level);
    } else {
      source.type = 'triangle';
      source.frequency.setValueAtTime(from, at);
      source.frequency.exponentialRampToValueAtTime(to, at + seconds);
      source.connect(level);
    }
    playing.add(source);
    source.onended = () => {
      source.disconnect();
      level.disconnect();
      playing.delete(source);
      if (stopped && !playing.size) out.disconnect();
    };
    source.start(at);
    source.stop(at + seconds);
  }
  function piston(duration: number) {
    cue(duration, 2200, 320, 0.31, true);
    cue(duration, 136, 68, 0.065);
    cue(0.18, 110, 33, 0.2, false, duration * 0.8);
  }
  return {
    step(before: number, now: number) {
      const rising = now < before;
      const cross = (p: number) => (rising ? before > p && now <= p : before < p && now >= p);
      if (pickup) {
        if (cross(0.82)) piston(0.55);
        if (cross(0.59)) {
          cue(1.3, 60, 172, 0.09);
          cue(1.25, 300, 1200, 0.21, true);
        }
        if (cross(0.29)) piston(0.35);
        return;
      }
      if (cross(0.04) && !rising) {
        cue(4.6, 230, 2700, 0.35, true);
        cue(4, 44, 74, 0.076);
      }
      if (cross(0.3)) {
        cue(2.2, 3800, 620, 0.31, true);
        if (!rising) audioManager.flight.play('descent');
      }
      if (cross(0.46)) {
        cue(2.7, 148, 42, 0.08);
        cue(2, 550, 180, 0.32, true);
      }
      if (ground) {
        if (cross(0.405)) piston(0.85);
        if (cross(touchdown) && !rising) audioManager.flight.play('touchdown');
        if (cross(0.666) || cross(rampOpen) || cross(0.962)) piston(0.54);
        if (cross(0.884)) cue(0.22, 128, 39, 0.11);
        if (cross(rising ? rollEnd : rollStart)) {
          cue(2.45, rising ? 84 : 36, rising ? 36 : 92, 0.072);
          cue(1.7, 440, 990, 0.1, true);
        }
      }
      if (rising && ground && cross(touchdown)) audioManager.flight.play('recall');
    },
    stop() {
      stopped = true;
      if (!playing.size) return out.disconnect();
      out.gain.setTargetAtTime(0, ctx.currentTime, 0.012);
      for (const source of playing) source.stop(ctx.currentTime + 0.06);
    },
  };
}
