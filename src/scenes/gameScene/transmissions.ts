import { chapters, radioSetting, type Line } from '@/config/story/chapters';
import { allied, canBridge } from '@/systems/narrative/consequences';
import { getPlayerState, type PlayerStateData } from '@/systems/PlayerState';
import { mountUiLayer } from '@/ui/dom';
import { receiver } from '../cinematics/radio';
import type { Sector } from './gameplaySession';

function reply(state: PlayerStateData): Line | undefined {
  if (state.level === 2) return ['elara', 'If you hear this, we have already been here.'];
  if (state.level === 14 && canBridge(state))
    return ['echo', 'When the fleet is clear, fly to both signals. We can save both skies.'];
  if (state.level === 13) return ['echo', 'Two young rays together can carry the song.'];
  if (state.level === 4) {
    if (state.truce) return ['veyra', 'You gave me room to leave. Clear a transport and I’ll cover you.'];
    if (state.duels) return ['veyra', 'I remember your flying. Give me room to break away.'];
  }
  if (state.level === 6 && state.rescues) return ['veyra', 'My daughter was on one of those transports. Thank you.'];
  if (state.level === 8 && allied(state.rescues ?? 0, state.truce))
    return ['veyra', 'I know a way through the dark. I’ll take the first shot.'];
  if (state.level === 10 && state.duels && !state.truce)
    return ['veyra', 'We could spend another six days fighting. Or we could find her.'];
  if (state.level === 12 && state.passages)
    return ['echo', 'Kestrel’s logs list the same discoveries as ours. In reverse order.'];
}

// Reserve a quiet corner only while clear. Never immobilise the pilot for a transmission.
export function transmissions({ scene, voyage, levelManager, enemyPool, hazardBeamSystem }: Sector) {
  if (voyage && voyage.mode !== 'plus') return;
  const chapter = chapters[levelManager.currentLevel - 1];
  let index = 0,
    remaining = 0,
    next = 6;
  let layer: HTMLElement | undefined;
  let radio: ReturnType<typeof receiver> | undefined;
  function unsafe() {
    const { width, height } = scene.scale;
    if (
      height < 400 ||
      hazardBeamSystem.getGroup().countActive(true) ||
      enemyPool.getEnemyBulletGroup().countActive(true) > 12
    )
      return true;
    const right = Math.min(420, width * (width < 700 ? 0.58 : 0.38)) + 0.02 * width + 20;
    const top = height * 0.97 - 145;
    for (const body of scene.physics.world.bodies) {
      if (body.enable && body.left <= right && body.bottom > top) return true;
    }
    return false;
  }
  function update(dt: number, blocked: boolean) {
    if (!remaining && index >= 2) return;
    const now = levelManager.travelSeconds;
    if (!remaining && now < next) return;
    const off = radioSetting.get() === 'off';
    if (blocked || off || unsafe()) {
      if (radio && !radio.node.hidden) radio.node.hidden = true;
      if (off) remaining = 0;
      return;
    }
    if (remaining && radio) {
      remaining = Math.max(0, remaining - dt);
      if (!remaining) {
        radio.node.hidden = true;
        next = Math.max(next, now + 4);
      } else if (radio.node.hidden) radio.show();
      return;
    }
    const line = index === 0 ? (voyage ? chapter.reprise : chapter.call) : reply(getPlayerState(scene.registry));
    index++;
    if (!line) return;
    if (!radio) {
      layer = mountUiLayer();
      radio = receiver();
      radio.node.classList.add('radio--flight');
      layer.append(radio.node);
    }
    radio.speak(line);
    remaining = 4800;
    next = now + 15;
  }
  return { update, destroy: () => layer?.remove() };
}
