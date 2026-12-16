import Phaser from 'phaser';
import { radioSetting } from '@/config/story/chapters';
import { story } from '@/config/story/catalog';
import { getVisualQualityProfile } from '@/config/visualQuality';
import { audioManager } from '@/systems/AudioManager';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';
import { filmImage } from '@/systems/flight/filmSprites';
import { ease } from '@/systems/flight/passage';
import { returnFlight } from '@/systems/narrative/returnFlight';
import type { PlayerStateData } from '@/systems/PlayerState';
import { createSeededRandom } from '@/utils/seededRandom';

// Leave a quiet centre lane and keep named craft distinct from the distant fleet.
// Each silhouette lives in the GPU buffer. Only a viewport change rebuilds it.
export function returnFleet(scene: Phaser.Scene, state: PlayerStateData, motion: boolean) {
  const flight = returnFlight(state);
  const size = getVisualQualityProfile().tier === 'low' ? Math.ceil(flight.count / 4) : flight.count;
  if (radioSetting.get() === 'full') void audioManager.speech.preload(flight.opening);
  const fleet = scene.add.spriteGPULayer('transit', size).setDepth(-7).setTimerPaused(true).setVisible(false);
  const light = scene.add
    .image(0, 0, PARTICLE_ATLAS, PARTICLE.flare)
    .setBlendMode(Phaser.BlendModes.ADD)
    .setDepth(-6)
    .setTint(0xffcd86)
    .setVisible(false);
  const leads = [
    flight.ferry && scene.add.image(0, 0, 'transit', '0').setTint(0xffdb90),
    flight.meridian && scene.add.image(0, 0, 'transit', '1'),
    flight.veyra && scene.add.image(0, 0, 'helper-ship').setTint(0xffb6db),
    flight.korven && scene.add.image(0, 0, 'fighter-texture', '1').setTint(0xffb387),
    flight.family && filmImage(scene, 3, -5).setTint(0x9feaff),
  ];
  for (const ship of leads) if (ship) ship.setDepth(-5).setVisible(false);
  let width = 0,
    height = 0,
    beat = -1,
    call = -1;
  function populate(w: number, h: number) {
    const random = createSeededRandom('home-' + state.runSeed);
    width = w;
    height = h;
    const unit = Math.min(w, h);
    const frame = scene.textures.getFrame('transit', '0');
    if (fleet.memberCount) fleet.resize(size, true);
    for (let i = 0; i < size; i++) {
      const side = i % 2 ? 1 : -1,
        z = random() ** 1.8;
      const dx = side * (0.06 + z * 0.51) * (0.84 + 0.28 * random());
      const dy = z * (0.06 + 0.39 * random()) + 0.022 * (random() - 0.5) - 0.12 * Math.abs(dx);
      const scale = (unit * (0.009 + z * 0.014 + (i % 13 === 0 ? 0.046 * z : 0))) / frame.cutWidth;
      const duration = 14000 + random() * 5800;
      const tint = random() < 0.22 ? 0xffdc9c : 0x9edbff;
      fleet.addMember({
        frame: String(i % 2),
        x: { base: w * (0.5 + dx), amplitude: -w * dx * 0.24, duration },
        y: { base: h * (0.34 + dy), amplitude: -h * dy * 0.24, duration },
        rotation: side * 0.22,
        scaleX: scale,
        scaleY: scale,
        alpha: { base: 0.5 + 0.32 * z, amplitude: 0.14, duration: 1500 + random() * 2500 },
        tintTopLeft: tint,
        tintBottomLeft: tint,
        tintTopRight: tint,
        tintBottomRight: tint,
      });
    }
  }
  return (elapsed: number) => {
    const { width: w, height: h } = scene.scale;
    if (w !== width || h !== height) populate(w, h);
    const t = motion ? elapsed : 0,
      unit = Math.min(w, h);
    const reveal = motion ? ease((t - 2.6) / 3.2) : 1;
    const fade = 1 - ease((elapsed - 29) / 5);
    fleet
      .resetTimer(t * 1000)
      .setAlpha(reveal * fade * 0.91)
      .setVisible(fade * reveal > 0);
    light
      .setVisible(fade > 0)
      .setPosition(w * 0.5, h * 0.34)
      .setDisplaySize(unit * (0.38 + reveal), unit * 0.1)
      .setAlpha((0.28 + 0.47 * reveal) * fade);
    leads.forEach((ship, i) => {
      if (!ship) return;
      const a = motion ? ease((t - i * 0.7) / 1.8) : 1;
      const side = i % 2 ? 1 : -1;
      const span = unit * (i === 4 ? 0.31 : i < 2 ? 0.13 : 0.058);
      ship
        .setVisible(a * fade > 0)
        .setAlpha(a * fade * 0.88)
        .setPosition(
          w * (0.5 + side * (0.095 + i * 0.057) * (0.25 + 0.75 * a)),
          h * (0.34 + a * (i === 4 ? -0.12 : 0.12 + i * 0.045) + 0.015 * Math.sin(t + i))
        )
        .setDisplaySize(span, (span * ship.height) / ship.width)
        .setRotation(side * (i < 2 ? 0.22 : 0.07));
    });
    const next = Math.floor((elapsed - 5.8) / 0.48);
    if (next >= 0 && next !== beat && next < flight.voices.length * 2) {
      beat = next;
      const notes = story.voices[flight.voices[Math.floor(next / 2)]].notes;
      audioManager.playDiscoveryNote(notes[next % 2], 0.54);
    }
    if (elapsed >= 6.5 || radioSetting.get() === 'off') return '';
    const reply = flight.opening === 'guided' && elapsed >= 4.1;
    const id = reply ? 'countOn' : flight.opening;
    if (call !== Number(reply)) {
      call = Number(reply);
      audioManager.speech.play(id);
    }
    return story.script[id][1];
  };
}
