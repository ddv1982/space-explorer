import type { LevelSectionConfig, RecoveryDropConfig, SignatureWaveConfig } from '@/config/LevelsConfig';

export class AuthoredEventTracker {
  private readonly triggered = new Set<string>();

  claim(
    sectionId: string,
    type: 'wave' | 'drop',
    eventId: string,
    triggerProgress: number,
    sectionProgress: number
  ): boolean {
    const key = `${sectionId}:${type}:${eventId}`;
    if (this.triggered.has(key) || sectionProgress < triggerProgress) return false;

    this.triggered.add(key);
    return true;
  }
}

interface AuthoredSectionActions {
  spawnWave: (wave: SignatureWaveConfig) => void;
  spawnDrop: (drop: RecoveryDropConfig) => void;
}

export class AuthoredSectionCoordinator {
  private readonly events = new AuthoredEventTracker();

  update(section: LevelSectionConfig | null, progress: number, actions: AuthoredSectionActions): void {
    if (!section) return;

    for (const wave of section.signatureWaves ?? []) {
      if (this.events.claim(section.id, 'wave', wave.id, wave.triggerProgress, progress)) {
        actions.spawnWave(wave);
      }
    }
    for (const drop of section.recoveryDrops ?? []) {
      if (this.events.claim(section.id, 'drop', drop.id, drop.triggerProgress, progress)) {
        actions.spawnDrop(drop);
      }
    }
  }
}
