import Phaser from 'phaser';
import type { BossPhaseConfig, LevelConfig } from '../config/LevelsConfig';
import { colorToHexString, mixColor } from '../utils/colorUtils';
import { getMainGunProfile, type MainGunId } from '../config/shipSystems';
import { NEON_TEXT } from '../ui/neonTheme';
import type { ChainState } from './ScoreManager';
import { HudAnnouncementTweens } from './hud/announcementTweens';
import {
  ANNOUNCEMENT_GLOW_PADDING,
  createHudWidgets,
  relayoutHudWidgets,
  updateBossBarSprites,
  updateChainSprites,
  updateGunChargeSprites,
  updateHullSprites,
  updateProgressSprites,
  updateReserveSprites,
  updateScoreDigits,
  updateShieldSprites,
  updateSurgeSprites,
  type HudWidgets,
} from './hud/hudSprites';
import {
  getLayoutMetrics,
  resolveChainReadout,
  shouldRenderMeterRatio,
  type HudLayoutMetrics,
} from './hud/statusBarLayout';

const DEFAULT_ACCENT = 0x54dcff;

export class HUD {
  private scene!: Phaser.Scene;
  private widgets!: HudWidgets;
  private layout!: HudLayoutMetrics;
  private announcementTweens!: HudAnnouncementTweens;
  private accentColor = DEFAULT_ACCENT;
  private bossVisible = false;
  private phases?: readonly BossPhaseConfig[];
  private bossName = '';
  private currentHp: number | null = null;
  private currentMaxHp: number | null = null;
  private currentLives: number | null = null;
  private currentShields: number | null = null;
  private currentScore: number | null = null;
  private currentProgress: number | null = null;
  private currentChainLabel: string | null = null;
  private currentChainColor = '';
  private currentSurgeRatio: number | null = null;
  private currentBossHp: number | null = null;
  private currentBossMaxHp: number | null = null;
  private currentGun: MainGunId | null = null;
  private homeGun: MainGunId = 'lance';
  private currentGunCharge: number | null = null;
  private swapHint = false;

  create(scene: Phaser.Scene, levelConfig?: LevelConfig): void {
    this.scene = scene;
    this.phases = levelConfig?.boss?.phases;
    this.currentHp = null;
    this.currentMaxHp = null;
    this.currentLives = null;
    this.currentShields = null;
    this.currentScore = null;
    this.currentProgress = null;
    this.currentChainLabel = null;
    this.currentChainColor = '';
    this.currentSurgeRatio = null;
    this.currentBossHp = null;
    this.currentBossMaxHp = null;
    this.currentGun = null;
    this.homeGun = 'lance';
    this.currentGunCharge = null;
    this.swapHint = false;
    this.bossVisible = false;

    const levelAccent = levelConfig?.accentColor ?? DEFAULT_ACCENT;
    this.accentColor = mixColor(DEFAULT_ACCENT, levelAccent, 0.8);
    this.widgets = createHudWidgets({
      scene,
      labelColor: colorToHexString(mixColor(0xd8f4ff, levelAccent, 0.28)),
      sectorColor: colorToHexString(mixColor(0x7fdcff, levelAccent, 0.62)),
    });

    this.announcementTweens = new HudAnnouncementTweens({
      scene: this.scene,
      announcementText: this.widgets.announcementText,
      announcementRule: this.widgets.announcementRule,
      glowPadding: ANNOUNCEMENT_GLOW_PADDING,
      sectorText: this.widgets.sectorText,
      levelText: this.widgets.levelText,
      getLayoutMetrics: () => this.layout,
    });

    this.relayout();
  }

  relayout(): void {
    if (!this.scene) {
      return;
    }

    // Only viewport changes and the gun row appearing or disappearing alter the layout.
    const layout = getLayoutMetrics(this.scene, this.currentGun !== null);
    this.layout = layout;
    relayoutHudWidgets(this.widgets, layout, this.accentColor, this.currentGun !== null);
    this.announcementTweens.relayout(layout);
    this.fitBossName();
    this.syncGunLabel();
    updateScoreDigits(this.widgets.sprites, this.currentScore ?? 0);
    updateHullSprites(this.widgets.sprites, this.currentHp, this.currentMaxHp, layout);
    updateReserveSprites(this.widgets.sprites, this.currentLives ?? 0, layout);
    updateShieldSprites(this.widgets.sprites, this.currentShields ?? 0, layout);
    updateSurgeSprites(this.widgets.sprites, this.currentSurgeRatio, layout);
    updateGunChargeSprites(
      this.widgets.sprites,
      this.currentGun !== null,
      this.currentGunCharge ?? 1,
      this.currentGun !== this.homeGun,
      layout
    );
    updateProgressSprites(this.widgets.sprites, this.currentProgress, this.accentColor, layout);
    this.syncChainBadge();
    updateBossBarSprites(this.widgets.sprites, this.bossVisible, this.currentBossHp, this.currentBossMaxHp, layout);
  }

  showLevelAnnouncement(levelName: string, levelNumber: number): void {
    this.announcementTweens.showLevelAnnouncement(levelName, levelNumber);
  }

  updateShields(shields: number): void {
    if (this.currentShields === shields) {
      return;
    }

    this.currentShields = shields;
    updateShieldSprites(this.widgets.sprites, shields, this.layout);
  }

  showBossBar(name: string = 'BOSS'): void {
    if (this.bossVisible) return;

    this.bossVisible = true;
    this.widgets.bossNameText.setVisible(true);
    this.bossName = name.toUpperCase();
    if (this.phases?.[0]?.title) this.showBossPhaseAnnouncement(1);
    else {
      this.widgets.bossNameText.setText(this.bossName);
      this.fitBossName();
    }
    updateBossBarSprites(this.widgets.sprites, true, this.currentBossHp, this.currentBossMaxHp, this.layout);
  }

  private fitBossName() {
    const label = this.widgets.bossNameText;
    label.setScale(Math.min(1, this.layout.announcementMaxWidth / label.width));
  }

  hideBossBar(): void {
    if (!this.bossVisible) return;
    this.bossVisible = false;
    this.currentBossHp = null;
    this.currentBossMaxHp = null;
    this.widgets.bossNameText.setVisible(false);
    updateBossBarSprites(this.widgets.sprites, false, null, null, this.layout);
  }

  updateBossHp(hp: number, maxHp: number): void {
    if (!this.bossVisible) return;

    if (this.currentBossHp === hp && this.currentBossMaxHp === maxHp) {
      return;
    }

    this.currentBossHp = hp;
    this.currentBossMaxHp = maxHp;
    updateBossBarSprites(this.widgets.sprites, true, hp, maxHp, this.layout);
  }

  update(hp: number, maxHp: number, score: number, progress: number, lives: number): void {
    if (this.currentHp !== hp || this.currentMaxHp !== maxHp) {
      this.currentHp = hp;
      this.currentMaxHp = maxHp;
      this.widgets.hpText.setText(`${Math.round(hp * 100) / 100}/${maxHp}`);
      updateHullSprites(this.widgets.sprites, hp, maxHp, this.layout);
    }

    if (this.currentLives !== lives) {
      this.currentLives = lives;
      updateReserveSprites(this.widgets.sprites, lives, this.layout);
    }

    if (this.currentScore !== score) {
      updateScoreDigits(this.widgets.sprites, score);
      this.currentScore = score;
    }

    const clampedProgress = Math.min(progress, 1);
    const layout = this.layout;
    if (
      this.currentProgress === null ||
      Math.abs(clampedProgress - this.currentProgress) >= 1 / layout.progressWidth ||
      clampedProgress === 0 ||
      clampedProgress === 1
    ) {
      this.currentProgress = clampedProgress;
      updateProgressSprites(this.widgets.sprites, clampedProgress, this.accentColor, layout);
    }
  }

  updateChainMeter(chainState: ChainState): void {
    const readout = resolveChainReadout(chainState);

    if (readout.label === this.currentChainLabel) {
      return;
    }

    this.currentChainLabel = readout.label;
    this.currentChainColor = readout.color;
    // setText uploads the changed label. Apply its colour first to avoid a second canvas upload.
    this.widgets.chainText.style.color = readout.color;
    this.widgets.chainText.setText(readout.label);
    this.widgets.chainText.setVisible(readout.label !== '');
    this.syncChainBadge();
  }

  updateSurge(ratio: number): void {
    const clampedRatio = Math.max(0, Math.min(1, ratio));
    const layout = this.layout;

    if (!shouldRenderMeterRatio(this.currentSurgeRatio, clampedRatio, 1 / layout.hullWidth)) {
      return;
    }

    this.currentSurgeRatio = clampedRatio;
    updateSurgeSprites(this.widgets.sprites, clampedRatio, layout);
  }

  /**
   * The gun row: from sector 3 the current gun's name and the special-gun charge. A sector without one
   * (gun null) keeps the row hidden and the cluster its old size.
   */
  updateGunCharge(gun: MainGunId | null, charge: number, homeGun: MainGunId = 'lance'): void {
    const clampedCharge = Math.max(0, Math.min(1, charge));
    const homeChanged = homeGun !== this.homeGun;
    this.homeGun = homeGun;
    if (gun !== this.currentGun || homeChanged) {
      const rowChanged = (gun === null) !== (this.currentGun === null);
      this.currentGun = gun;
      this.currentGunCharge = clampedCharge;
      if (rowChanged) this.relayout();
      else {
        this.syncGunLabel();
        updateGunChargeSprites(this.widgets.sprites, gun !== null, clampedCharge, gun !== this.homeGun, this.layout);
      }
      return;
    }
    if (gun === null) return;
    const layout = this.layout;
    if (!shouldRenderMeterRatio(this.currentGunCharge, clampedCharge, 1 / layout.gunBarWidth)) return;
    this.currentGunCharge = clampedCharge;
    updateGunChargeSprites(this.widgets.sprites, true, clampedCharge, gun !== this.homeGun, layout);
  }

  /** The keyboard hint beside the gun row; it only shows while the row does. */
  setSwapHint(visible: boolean): void {
    if (visible === this.swapHint) return;
    this.swapHint = visible;
    this.widgets.gunHint.setVisible(visible && this.currentGun !== null);
  }

  showBossWarning(name: string): void {
    this.announcementTweens.showBossWarning(name);
  }

  showBossPhaseAnnouncement(phase: number): void {
    const title = this.phases?.[phase - 1]?.title;
    this.widgets.bossNameText.setText(
      this.bossName + '  /  ' + (title ? phase + ' · ' + title.toUpperCase() : 'PHASE ' + phase)
    );
    this.fitBossName();
  }

  showHelperWingAnnouncement(helperCount: number): void {
    this.announcementTweens.showHelperWingAnnouncement(helperCount);
  }

  showPicketOnlineAnnouncement(): void {
    this.announcementTweens.showPicketOnlineAnnouncement();
  }

  showEliteWaveAnnouncement(title?: string): void {
    this.announcementTweens.showEliteWaveAnnouncement(title);
  }

  showHelperWingDepletedAnnouncement(): void {
    this.announcementTweens.showHelperWingDepletedAnnouncement();
  }

  private syncGunLabel(): void {
    const { gunName, gunHint } = this.widgets;
    const gun = this.currentGun;
    gunName.setVisible(gun !== null);
    gunHint.setVisible(this.swapHint && gun !== null);
    if (gun === null) return;
    gunName.style.color = gun !== this.homeGun ? NEON_TEXT.gold : NEON_TEXT.cyan;
    gunName.setText(getMainGunProfile(gun).name);
  }

  private syncChainBadge(): void {
    updateChainSprites(
      this.widgets.sprites,
      this.currentChainLabel ? this.widgets.chainText.getBounds() : null,
      Phaser.Display.Color.HexStringToColor(this.currentChainColor || '#ffffff').color
    );
  }
}
