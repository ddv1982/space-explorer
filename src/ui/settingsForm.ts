import { choice, choiceRow } from '@/ui/navigation';
import { radioSetting } from '@/config/story/chapters';
import {
  DIFFICULTIES,
  difficultyRules,
  difficultyNames,
  type GameplayDifficultyTier,
} from '../config/gameplayDifficulty';
import { flightContrast, qualityNames, type VisualQualityTier } from '../config/visualQuality';
import type { AudioVolumes } from '../config/audioSettings';
import { getAutoFireSettings, setAutoFire, type AutoFireInput } from '../config/autoFireSettings';
import { getBackgroundMotion, setBackgroundMotion, getMotionSettings, setScreenShake } from '../config/motionSettings';
import { audioManager } from '../systems/AudioManager';
import { isTouchMobileDevice } from '../utils/device';
import { h } from './dom';

type VolumeChannel = keyof AudioVolumes;

const VOLUME_SLIDERS: ReadonlyArray<[VolumeChannel, string]> = [
  ['music', 'MUSIC VOLUME'],
  ['effects', 'SFX VOLUME'],
  ['voice', 'VOICE VOLUME'],
  ['environment', 'ENVIRONMENT'],
  ['engines', 'ENGINES'],
];

/**
 * Applies one volume from a trusted input event: audio resumes first (the gesture may be the first
 * on the page), then the runtime clamps, stores and returns the mix, which the sliders mirror.
 */
export function applyVolumeSetting(channel: VolumeChannel, value: number): AudioVolumes {
  audioManager.resumeFromUserGesture();
  return audioManager.setVolume(channel, value);
}

interface SettingsForm {
  element: HTMLElement;
  volumeHint: HTMLElement;
  /** Re-reads the volumes, autofire and motion settings, which the other screen may have changed. */
  sync: () => void;
}

interface TierSelector<T extends string> {
  element: HTMLElement;
  setValue: (tier: T) => void;
}

/** One label per row. The pressed segment carries the current setting. */
function createTierSelector<T extends string>(config: {
  label: string;
  tiers: readonly T[];
  names?: Record<T, string>;
  hint?: (value: T) => string;
  value: T;
  onSelect: (tier: T) => boolean;
}): TierSelector<T> {
  let value = config.value;
  const caption = h('span', { 'aria-hidden': 'true' }, config.label);
  const hint = config.hint && h('small', { className: 'ui-tier__hint', 'aria-live': 'polite' });
  const buttons = config.tiers.map((tier) => {
    const label = (config.names?.[tier] ?? tier).toUpperCase();
    const button = h('button', { type: 'button', className: 'ui-btn' }, label);
    // Segments share the row in proportion to their label length.
    button.style.flexGrow = String(label.length + 3);
    button.addEventListener('click', () => {
      if (tier === value || !config.onSelect(tier)) return;
      selector.setValue(tier);
    });
    return button;
  });
  const selector: TierSelector<T> = {
    element: h(
      'div',
      { className: 'ui-tier', role: 'group', 'aria-label': config.label },
      caption,
      h('div', { className: 'ui-tier__options' }, ...buttons),
      hint
    ),
    setValue(next) {
      value = next;
      if (hint && config.hint) hint.textContent = config.hint(next);
      buttons.forEach((button, index) => choice(button, config.tiers[index] === next));
    },
  };
  selector.setValue(value);
  choiceRow(selector.element);
  return selector;
}

/**
 * The Command Deck and Pause share this form. Touch devices also offer keyboard autofire
 * because a keyboard may connect later.
 */
export function createSettingsForm(config: {
  surface: 'menu' | 'pause';
  difficulty: GameplayDifficultyTier;
  quality: VisualQualityTier;
  onSelectDifficulty: (tier: GameplayDifficultyTier) => boolean;
  onSelectQuality: (tier: VisualQualityTier) => boolean;
}): SettingsForm {
  const difficulty = createTierSelector({
    label: 'Difficulty',
    tiers: DIFFICULTIES,
    names: difficultyNames,
    hint: (tier) => {
      const { damage, repair, pickups } = difficultyRules[tier];
      return (
        damage +
        '× damage · ' +
        (isFinite(repair) ? '+' + repair + ' HP' : 'Full repair') +
        ' at refit · Pickups up to ' +
        pickups +
        ' shields'
      );
    },
    value: config.difficulty,
    onSelect: config.onSelectDifficulty,
  });
  const quality = createTierSelector({
    label: 'Quality',
    tiers: ['low', 'auto', 'ultra'],
    names: qualityNames,
    value: config.quality,
    onSelect: config.onSelectQuality,
  });

  const contrast = createTierSelector({
    label: 'Flight contrast',
    tiers: ['cinematic', 'balanced', 'high'],
    value: flightContrast.get(),
    onSelect: (tier) => {
      audioManager.playUi();
      flightContrast.set(tier);
      return true;
    },
  });
  const autoFireRows: ReadonlyArray<[AutoFireInput, string]> = isTouchMobileDevice()
    ? [
        ['touch', 'Touch autofire'],
        ['keyboard', 'Keys autofire'],
      ]
    : [['keyboard', 'Autofire']];
  const autoFire = autoFireRows.map(([input, label]) => {
    const selector = createTierSelector({
      label,
      tiers: ['off', 'on'],
      value: getAutoFireSettings()[input] ? 'on' : 'off',
      onSelect: (tier) => {
        audioManager.playUi();
        setAutoFire(input, tier === 'on');
        return true;
      },
    });
    return { input, selector };
  });
  const showAutoFire = (): void => {
    const settings = getAutoFireSettings();
    for (const { input, selector } of autoFire) selector.setValue(settings[input] ? 'on' : 'off');
  };

  const radio = createTierSelector({
    label: 'Story',
    tiers: ['full', 'text', 'off'],
    value: radioSetting.get(),
    onSelect: (tier) => {
      audioManager.playUi();
      radioSetting.set(tier);
      if (tier !== 'full') audioManager.speech.stop();
      return true;
    },
  });
  const background = createTierSelector({
    label: 'Background',
    tiers: ['still', 'glide'],
    value: getBackgroundMotion(),
    onSelect: (tier) => {
      audioManager.playUi();
      setBackgroundMotion(tier);
      return true;
    },
  });
  const screenShake = createTierSelector({
    label: 'Screen shake',
    tiers: ['off', 'on'],
    value: getMotionSettings().screenShake ? 'on' : 'off',
    onSelect: (tier) => {
      audioManager.playUi();
      setScreenShake(tier === 'on');
      return true;
    },
  });

  const volumeHint = h(
    'span',
    { className: 'ui-volume-hint', id: 'volume-keys-' + config.surface },
    h('b', {}, 'WASD'),
    ' Navigate  ·  ',
    h('b', {}, '← →'),
    ' Adjust volume'
  );
  const sliders = new Map<VolumeChannel, { input: HTMLInputElement; readout: HTMLOutputElement }>();
  const showVolumes = (values: AudioVolumes): void => {
    for (const [key, { input, readout }] of sliders) {
      const percent = Math.round(values[key] * 100);
      input.value = String(percent);
      input.style.setProperty('--v', String(values[key]));
      input.setAttribute('aria-valuetext', `${percent}%`);
      readout.textContent = `${percent}%`;
    }
  };
  const sliderCells = VOLUME_SLIDERS.map(([key, label]) => {
    const input = h('input', {
      type: 'range',
      min: '0',
      max: '100',
      step: '1',
      'aria-label': label,
      'aria-describedby': volumeHint.id,
    });
    const readout = h('output', { className: 'ui-slider__value' });
    input.addEventListener('input', () => showVolumes(applyVolumeSetting(key, Number(input.value) / 100)));
    // A short preview on release, so the effects level can be judged without starting a run.
    if (key === 'effects') input.addEventListener('change', () => audioManager.playUi('uiConfirm'));
    sliders.set(key, { input, readout });
    return h(
      'div',
      { className: 'ui-slider-cell' },
      h(
        'label',
        { className: 'ui-slider' },
        h('span', { className: 'ui-slider__label' }, label.replace(' VOLUME', '')),
        input,
        readout
      )
    );
  });
  showVolumes(audioManager.getVolumes());

  const caption = (text: string) => h('p', { className: 'ui-caption' }, text);

  return {
    volumeHint,
    element: h(
      'div',
      { className: `ui-settings ui-settings--${config.surface}`, 'data-nav-group': '' },
      caption('GAMEPLAY'),
      difficulty.element,
      ...autoFire.map(({ selector }) => selector.element),
      caption('VISUALS'),
      quality.element,
      contrast.element,
      screenShake.element,
      background.element,
      caption('AUDIO'),
      radio.element,
      h('div', { className: 'ui-sliders' }, ...sliderCells)
    ),
    sync: () => {
      showVolumes(audioManager.getVolumes());
      showAutoFire();
      radio.setValue(radioSetting.get());
      contrast.setValue(flightContrast.get());
      background.setValue(getBackgroundMotion());
      screenShake.setValue(getMotionSettings().screenShake ? 'on' : 'off');
    },
  };
}
