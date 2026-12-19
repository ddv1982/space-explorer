import { flightInset } from '@/utils/flightFrame';
import { story } from '@/config/story/catalog';
import { audioManager } from '@/systems/AudioManager';
import { radioSetting, type Line } from '@/config/story/chapters';
import { captionMs, openingCall } from '@/systems/narrative/dialogue';
import { reply } from '@/systems/narrative/CampaignDirector';
import { getPlayerState } from '@/systems/PlayerState';
import { flightReceiver, preloadPortrait } from '../cinematics/radio';
import type { Flight } from './gameplaySession';

// Reserve a quiet corner only while clear. Never immobilise the pilot for a transmission.
export function transmissions({ scene, voyage, campaign, levelManager, enemyPool, hazardBeamSystem }: Flight) {
  if (!campaign) return;
  const chapter = story.chapters[levelManager.currentLevel - 1];
  const intro = openingCall(levelManager.currentLevel, chapter, voyage);
  void audioManager.speech.preload(intro);
  preloadPortrait(story.script[intro][0]);
  const used = new Set<Line>();
  let age = 0,
    gap = 0,
    index = 0,
    tipIndex = 0,
    next = levelManager.currentLevel === 1 ? 4 : 6;
  type Call = { line: Line; latestStart: number; urgent: boolean };
  let pending: Call | undefined;
  let active: Line | 'tip' | undefined;
  let remaining = 0;
  let voiceUntil = 0;
  let clearBackdrop = false;
  let radio: ReturnType<typeof flightReceiver> | undefined;
  function receiver() {
    return (radio ??= flightReceiver());
  }
  function post(line: Line, ttl = 9000, urgent = false) {
    if (radioSetting.get() === 'off' || used.has(line) || (pending?.urgent && !urgent)) return;
    pending = { line, latestStart: age + ttl - story.recordings[line][1], urgent };
    void audioManager.speech.preload(line);
    preloadPortrait(story.script[line][0]);
  }
  function start(call: Call | string) {
    clearBackdrop = false;
    const view = receiver();
    view.node.toggleAttribute('data-clear', false);
    if (typeof call === 'string') {
      active = 'tip';
      remaining = 5000;
      voiceUntil = age;
      view.tip(call);
      return;
    }
    active = call.line;
    pending = undefined;
    used.add(call.line);
    // The extra reading time must not delay the opening wave or tactical calls.
    voiceUntil = age + Math.max(2150, story.recordings[call.line][1]);
    remaining = captionMs(call.line);
    view.speak(call.line, call.latestStart - age);
  }
  function finish() {
    if (radio) radio.node.hidden = true;
    audioManager.speech.stop();
    active = undefined;
    gap = 1700;
  }
  function unsafe(ignoreBulletCount: boolean) {
    const { width, height } = scene.scale;
    if (
      hazardBeamSystem.getGroup().countActive(true) ||
      (!ignoreBulletCount && enemyPool.getEnemyBulletGroup().countActive(true) > 12)
    )
      return true;
    const { right, top } = receiver().bounds(width, height);
    const margin = Math.min(20, width * 0.02);
    const inset = flightInset(scene.scale);
    for (const body of scene.physics.world.bodies) {
      if (body.enable && body.left + inset <= right + margin && body.bottom > top) return true;
    }
    return false;
  }
  function cancel(line: Line) {
    if (pending?.line === line) pending = undefined;
    if (active === line) audioManager.speech.cancelPending();
  }
  function update(dt: number, blocked: boolean, combat: boolean) {
    age += dt;
    gap -= dt;
    const mode = radioSetting.get();
    if (mode === 'off') {
      if (active) finish();
      pending = undefined;
      return;
    }
    // Deadlines gate admission only. A speaker already on air gets to finish.
    if (pending && age > pending.latestStart) pending = undefined;
    if (active && radio) {
      if (blocked) {
        if (!radio.node.hidden) radio.node.hidden = true;
        return;
      }
      if (radio.node.hidden) radio.show();
      remaining -= dt;
      const speaking = audioManager.speech.speaking;
      // Only yield a caption when its replacement can start in this frame.
      const replacement = !speaking && pending?.urgent && age >= voiceUntil ? pending : undefined;
      const occupied = (!clearBackdrop || !!replacement) && unsafe(true);
      if (replacement && !occupied) return start(replacement);
      // Fade the backing once per line so passing shots never toggle the text.
      if (!clearBackdrop && occupied) {
        clearBackdrop = true;
        radio.node.toggleAttribute('data-clear', true);
      }
      if (speaking) remaining = Math.max(remaining, 1500);
      else if (remaining <= 0) finish();
      return;
    }
    if (blocked || (!pending?.urgent && (combat || gap > 0))) return;
    const now = levelManager.travelSeconds;
    if (!pending) {
      // Never queue a lesson behind dialogue once its encounter has passed.
      const tip = chapter.tips?.[tipIndex];
      if (tip && now >= tip[0]) {
        if (now > tip[1]) tipIndex++;
        else if (!unsafe(false)) {
          tipIndex++;
          return start(tip[2]);
        }
      }
      if (index >= 2 || now < next) return;
      const line = index === 0 ? intro : reply(getPlayerState(scene.registry));
      if (!line) {
        index++;
        return;
      }
      if (unsafe(false)) return;
      index++;
      next = now + 15;
      pending = { line, latestStart: Infinity, urgent: false };
    } else if (unsafe(pending.urgent)) return;
    start(pending);
  }
  return {
    update,
    get introducing() {
      return active === intro && (age < voiceUntil + 850 || audioManager.speech.speaking);
    },
    post,
    cancel,
    destroy() {
      audioManager.speech.clear();
      radio?.destroy();
    },
  };
}
