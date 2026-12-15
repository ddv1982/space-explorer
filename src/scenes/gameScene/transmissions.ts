import { flightInset } from '@/utils/flightFrame';
import { story } from '@/config/story/catalog';
import { audioManager } from '@/systems/AudioManager';
import { radioSetting, type Line } from '@/config/story/chapters';
import { openingCall } from '@/systems/narrative/dialogue';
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
    next = levelManager.currentLevel === 1 ? 4 : 6;
  type Call = { line: Line; latestStart: number; urgent: boolean };
  let pending: Call | undefined;
  let active: Call | undefined;
  let remaining = 0;
  const captionTail = 850;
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
  function finish() {
    if (radio) radio.node.hidden = true;
    audioManager.speech.stop();
    active = undefined;
    gap = 1700;
  }
  function unsafe(urgent: boolean) {
    const { width, height } = scene.scale;
    if (
      hazardBeamSystem.getGroup().countActive(true) ||
      (!urgent && enemyPool.getEnemyBulletGroup().countActive(true) > 12)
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
    if (active?.line === line) audioManager.speech.cancelPending();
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
      const hidden = blocked || unsafe(active.urgent);
      if (hidden !== radio.node.hidden) {
        if (hidden) radio.node.hidden = true;
        else radio.show();
      }
      // A hidden caption can wait for a clear lane. Audio follows the shared
      // context, so hazards and hit-stop never restart a word mid-syllable.
      const speaking = audioManager.speech.speaking;
      if (!hidden || speaking || active.latestStart !== Infinity) remaining -= dt;
      // Urgent replies may use the caption tail once the speaker has finished.
      if (!blocked && !speaking && remaining <= (pending?.urgent ? captionTail : 0)) finish();
      return;
    }
    if (blocked || (!pending?.urgent && (combat || gap > 0))) return;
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
      pending = { line, latestStart: Infinity, urgent: false };
    } else if (unsafe(pending.urgent)) return;
    active = pending;
    pending = undefined;
    used.add(active.line);
    remaining = Math.max(3000, story.recordings[active.line][1] + captionTail);
    receiver().speak(active.line, active.latestStart - age);
  }
  return {
    update,
    get introducing() {
      return active?.line === intro || pending?.line === intro;
    },
    post,
    cancel,
    destroy() {
      audioManager.speech.clear();
      radio?.destroy();
    },
  };
}
