import { describe, expect, mock, test } from 'bun:test';

import { mockPhaserModule } from './helpers/phaserMock';
import { menuActions } from '../src/scenes/menuScene/actions';
import { createSaveSlotRecord } from '../src/systems/SaveSlotStorage';
import { getPlayerState, getRunSummary } from '../src/systems/PlayerState';

mockPhaserModule();
const { audioManager } = await import('../src/systems/AudioManager');
const { applyVolumeSetting } = await import('../src/ui/settingsForm');
function deck() {
  const actions = {
    showHull: mock(),
    click: mock(),
    status: mock(),
    resume: mock(),
    launch: mock(),
    atlas: mock(),
    expedition: mock(),
  };
  const registry = new Map<string, unknown>();
  const record = createSaveSlotRecord('slot-1', getPlayerState(registry), getRunSummary(registry));
  const io = {
    difficulty: () => 'normal' as const,
    quality: () => 'auto' as const,
    saveDifficulty: mock(() => false),
    saveQuality: mock(() => false),
    reload: mock(),
    available: mock(() => true),
    read: mock(() => record),
    remove: mock(() => true),
  };
  return { ...menuActions(actions, io), actions, io, record };
}

describe('Command deck', () => {
  test('active choices do nothing and failed writes keep the current difficulty and quality', () => {
    const {
      handlers: { settings },
      io,
      actions,
    } = deck();
    expect(settings.onSelectDifficulty('normal')).toBe(false);
    expect(settings.onSelectQuality('auto')).toBe(false);
    expect(actions.click).not.toHaveBeenCalled();
    expect(settings.onSelectDifficulty('high')).toBe(false);
    expect(settings.onSelectQuality('low')).toBe(false);
    expect(actions.status.mock.calls).toEqual([
      ['Unable to save difficulty in this browser context.', true],
      ['Unable to save visual quality in this browser context.', true],
    ]);
    expect(io.reload).not.toHaveBeenCalled();
  });
  test('persists changed quality (Low and Ultra) before reload', () => {
    for (const tier of ['low', 'ultra'] as const) {
      const { handlers, io } = deck();
      const order: string[] = [];
      io.saveQuality.mockImplementation(() => {
        order.push('save');
        return true;
      });
      io.reload.mockImplementation(() => order.push('reload'));
      expect(handlers.settings.onSelectQuality(tier)).toBe(true);
      expect(io.saveQuality).toHaveBeenCalledWith(tier);
      expect(order).toEqual(['save', 'reload']);
    }
  });
  test('a checkpoint, a new run and an expedition cannot launch over one another', () => {
    const { actions, handlers, record, canRestart } = deck();
    handlers.onLoadSlot('slot-1', record.savedAt);
    handlers.onLoadSlot('slot-1', record.savedAt);
    handlers.onNewRun(null);
    handlers.onExpedition('daily', 20261213);
    expect(actions.resume).toHaveBeenCalledTimes(1);
    expect(actions.resume).toHaveBeenCalledWith(record);
    expect(actions.launch).not.toHaveBeenCalled();
    expect(actions.expedition).not.toHaveBeenCalled();
    expect(canRestart()).toBe(false);
  });
  test('stale or unavailable checkpoints cannot be deleted from the board', () => {
    const { actions, handlers, io, record } = deck();
    handlers.onDeleteSlot('slot-1', 'older');
    expect(io.remove).not.toHaveBeenCalled();
    io.available.mockReturnValue(false);
    handlers.onDeleteSlot('slot-1', record.savedAt);
    expect(io.remove).not.toHaveBeenCalled();
    expect(actions.status).toHaveBeenCalledWith('Save slots unavailable in this browser context.', true);
    io.available.mockReturnValue(true);
    handlers.onDeleteSlot('slot-1', record.savedAt);
    expect(io.remove).toHaveBeenCalledWith('slot-1');
    expect(actions.status).toHaveBeenCalledWith('SLOT 1 cleared.');
  });

  test('resumes audio in the trusted volume input before changing its value', () => {
    const events: string[] = [];
    const originalResume = audioManager.resumeFromUserGesture;
    const originalSetVolume = audioManager.setVolume;
    audioManager.resumeFromUserGesture = () => events.push('resume');
    audioManager.setVolume = (channel, volume) => {
      events.push(`set:${channel}=${volume}`);
      return { music: volume, effects: 1, voice: 0.85, engines: 1, environment: 1 };
    };

    try {
      expect(applyVolumeSetting('music', 0.55)).toEqual({
        music: 0.55,
        effects: 1,
        voice: 0.85,
        engines: 1,
        environment: 1,
      });
    } finally {
      audioManager.resumeFromUserGesture = originalResume;
      audioManager.setVolume = originalSetVolume;
    }

    expect(events).toEqual(['resume', 'set:music=0.55']);
  });
});
