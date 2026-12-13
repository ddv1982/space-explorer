import { recordings } from '@/config/story/recordings';
import { audioManager } from '@/systems/AudioManager';
import { chapters, radioSetting, type Line } from '@/config/story/chapters';
import { allied, canBridge } from '@/systems/narrative/consequences';
import { getPlayerState, type PlayerStateData } from '@/systems/PlayerState';
import { flightReceiver } from '../cinematics/radio';
import type { Flight } from './gameplaySession';

function reply(state: PlayerStateData): Line | undefined {
  if (state.level === 14) return canBridge(state) ? 'bridge' : 'reckoning';
  if (state.level === 9 && state.systems.late)
    return ({ overdrive: 'hunter', bulwark: 'armour', salvager: 'ghost' } as const)[state.systems.late];
  if (state.level === 2) return 'repeat';
  if (state.level === 13) return 'calves';
  if (state.level === 4) {
    if (state.truce) return 'trust';
    if (state.duels) return 'history';
  }
  if (state.level === 6 && allied(state.rescues ?? 0, state.truce)) return 'bastion';
  if (state.level === 6 && state.rescues) return 'daughter';
  if (state.level === 8 && allied(state.rescues ?? 0, state.truce)) return 'dark';
  if (state.level === 10 && state.duels && !state.truce) return 'peace';
  if (state.level === 12 && state.passages) return 'reverse';
}

// Reserve a quiet corner only while clear. Never immobilise the pilot for a transmission.
export function transmissions({ scene, voyage, campaign, levelManager, enemyPool, hazardBeamSystem }: Flight) {
  if (!campaign) return;
  const chapter = chapters[levelManager.currentLevel - 1];
  const intro = voyage ? chapter.reprise : chapter.call;
  void audioManager.speech.preload(intro);
  const used = new Set<Line>();
  let age = 0,
    gap = 0,
    index = 0,
    next = 6;
  type Call = { line: Line; until: number; urgent: boolean };
  let pending: Call | undefined;
  let active: Call | undefined;
  let remaining = 0;
  let interrupted: { call: Call; remaining: number; offset: number | null } | undefined;
  let radio: ReturnType<typeof flightReceiver> | undefined;
  function receiver() {
    return (radio ??= flightReceiver());
  }
  function post(line: Line, ttl = 9000, urgent = false) {
    if (radioSetting.get() === 'off' || used.has(line) || (pending?.urgent && !urgent)) return;
    if (urgent && active) {
      // Only chapter lines remain relevant indefinitely. Tactical calls expire.
      if (active.until === Infinity) interrupted = { call: active, remaining, offset: audioManager.speech.hold() };
      finish();
    }
    pending = { line, until: age + ttl, urgent };
    void audioManager.speech.preload(line);
  }
  function finish() {
    if (radio) radio.node.hidden = true;
    audioManager.speech.stop();
    active = undefined;
    gap = 1700;
  }
  function unsafe(urgent: boolean) {
    const { width, height } = scene.scale;
    if (
      !urgent &&
      (hazardBeamSystem.getGroup().countActive(true) || enemyPool.getEnemyBulletGroup().countActive(true) > 12)
    )
      return true;
    const { right, top } = receiver().bounds(width, height);
    const margin = Math.min(20, width * 0.02);
    for (const body of scene.physics.world.bodies) {
      if (body.enable && body.left <= right + margin && body.bottom > top) return true;
    }
    return false;
  }
  function cancel(line: Line) {
    if (interrupted?.call.line === line) interrupted = undefined;
    if (pending?.line === line) pending = undefined;
    if (active?.line === line) finish();
  }
  function update(dt: number, blocked: boolean, combat: boolean) {
    age += dt;
    gap -= dt;
    if (radioSetting.get() === 'off') {
      if (active) finish();
      pending = interrupted = undefined;
      return;
    }
    if (pending && age + recordings[pending.line][1] > pending.until) pending = undefined;
    if (active && age >= active.until) finish();
    if (active && radio) {
      if (blocked || (!active.urgent && combat) || unsafe(active.urgent)) {
        if (!radio.node.hidden) {
          radio.node.hidden = true;
          audioManager.speech.hold();
        }
        return;
      }
      if (radio.node.hidden) {
        radio.show();
        audioManager.speech.resume();
      }
      remaining -= dt;
      if (remaining <= 0) finish();
      return;
    }
    if (blocked || (!pending?.urgent && (combat || gap > 0))) return;
    if (interrupted && !pending?.urgent) {
      if (unsafe(false)) return;
      active = interrupted.call;
      remaining = interrupted.remaining;
      receiver().speak(active.line, interrupted.offset);
      interrupted = undefined;
      return;
    }
    const now = levelManager.travelSeconds;
    if (!pending) {
      if (index >= 2 || now < next) return;
      const line = index === 0 ? intro : reply(getPlayerState(scene.registry));
      if (!line) {
        index++;
        return;
      }
      if (unsafe(false)) return;
      index++;
      next = now + 15;
      pending = { line, until: Infinity, urgent: false };
    } else if (unsafe(pending.urgent)) return;
    active = pending;
    pending = undefined;
    used.add(active.line);
    remaining = Math.max(3000, recordings[active.line][1] + 850);
    receiver().speak(active.line);
  }
  return {
    update,
    post,
    cancel,
    destroy() {
      audioManager.speech.clear();
      radio?.destroy();
    },
  };
}
