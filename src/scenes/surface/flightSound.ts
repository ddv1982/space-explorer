import {
  type Landing,
  landingSeconds,
  boardingSeconds,
  gearDuration,
  gearStart,
  rampOpen,
  rollStart,
  rollEnd,
  touchdown,
} from '@/systems/exploration/landing';
import { audioManager } from '@/systems/AudioManager';

// Short envelopes are triggered by crossing a pose in either direction.
// All sources use the effects bus and stop with the shot on a skip.
export function flightSound(pose: Landing) {
  const audio = audioManager.ambience();
  if (!audio) return;
  const { bus, noise } = audio,
    ctx = bus.context;
  const ground = !pose.rover.spec.lift;
  let gear: AudioBuffer | undefined;
  if (ground && !pose.pickup)
    void audioManager.flight.prepare('gear')?.then((buffer) => {
      gear = buffer;
    });
  const out = ctx.createGain();
  out.gain.value = 0.56;
  out.connect(bus);
  let stopped = false;
  const playing = new Set<AudioScheduledSourceNode>();
  function track(source: AudioScheduledSourceNode, output: AudioNode) {
    playing.add(source);
    source.onended = () => {
      output.disconnect();
      playing.delete(source);
      if (stopped && !playing.size) out.disconnect();
    };
  }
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
    track(source, level);
    source.start(at);
    source.stop(at + seconds);
  }
  function extend() {
    const seconds = gearDuration * (pose.leaving ? boardingSeconds : landingSeconds);
    if (gear) {
      const slide = ctx.createBufferSource();
      slide.buffer = gear;
      slide.playbackRate.value = gear.duration / seconds;
      slide.connect(out);
      track(slide, slide);
      slide.start();
    } else piston(seconds);
    // Each shoe seats on its own patch of terrain at full travel.
    for (const foot of pose.feet) {
      const at = seconds - 0.08 + foot.rise * 0.002;
      cue(0.17, 145 / pose.weight, 52, 0.082, false, Math.max(0, at));
    }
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
      if (pose.pickup) {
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
        if (cross(rising ? gearStart + gearDuration : gearStart)) extend();
        if (cross(touchdown) && !rising) {
          audioManager.flight.play('touchdown');
          cue(0.52, 114, 39, 0.089 * pose.weight);
          cue(0.43, 850, 170, 0.13, true, 0.11);
        }
        if (cross(rising ? 0.722 : 0.666) || cross(rising ? rampOpen + 0.04 : rampOpen) || cross(rising ? 0.97 : 0.936))
          piston(rising ? 0.36 : 0.45);
        if (cross(0.884)) {
          cue(0.22, 128, 39, 0.095);
          cue(0.54, rising ? 430 : 1350, rising ? 1350 : 430, 0.14, true);
        }
        if (cross(rising ? rollEnd : rollStart)) {
          cue(rising ? 1.47 : 2.06, rising ? 84 : 36, rising ? 36 : 92, 0.032);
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
