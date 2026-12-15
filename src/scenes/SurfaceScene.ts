import Phaser from 'phaser';
import { getSelectedShipHull, type ShipHullId } from '@/config/shipHulls';
import { surfaces, vehicles } from '@/config/surfaces';
import { audioManager } from '@/systems/AudioManager';
import { getPlayerState } from '@/systems/PlayerState';
import { h, mountUiLayer } from '@/ui/dom';
import { rebindSceneLifecycleHandlers } from '@/utils/sceneLifecycle';
import { queueFilm } from './passage/vista';
import { key } from './surface/key';
import { planetaryAtlas } from './surface/atlas';
import { expedition } from './surface/expedition';
import './surface/surface.css';

interface Entry {
  bay?: boolean;
  level?: number;
  focus?: number;
  origin?: boolean;
}
const assets = [
  'surface-sky',
  'surface-relics',
  'surface-vehicle',
  'surface-scenery',
  'surface-flow',
  'surface-basalt',
  'surface-monuments',
];

/** A surface visit owns its own clock and textures. It never advances the campaign. */
export class SurfaceScene extends Phaser.Scene {
  private layer?: HTMLElement;
  private trip?: ReturnType<typeof expedition>;
  private closeAtlas?: () => void;
  private hull!: ShipHullId;
  private level = 0;
  private release: string[] = [];
  constructor() {
    super({ key: 'Surface' });
  }

  init(entry: Entry) {
    const state = getPlayerState(this.registry);
    this.level = entry.bay ? state.level : (entry.level ?? 0);
    this.hull = entry.bay ? (state.hull ?? 'vanguard') : getSelectedShipHull();
    this.layer = mountUiLayer();
    this.layer.classList.add('field');
    rebindSceneLifecycleHandlers(this, { onShutdown: this.cleanup, context: this });
  }
  preload() {
    if (!this.level) return;
    const loading = h('p', { className: 'field__loading', role: 'status' }, 'Preparing descent…');
    this.layer?.append(loading);
    this.release = [...assets, 'surface-ground', 'surface-wheel', 'passage', 'harbour', 'passage-' + this.hull].filter(
      (key) => !this.textures.exists(key)
    );
    queueFilm(this, this.hull);
    this.load.image('surface-basalt', '/assets/surfaces/basalt.webp');
    this.load.image('surface-sky', `/assets/surfaces/${this.level}.webp`);
    for (const id of ['relics', 'monuments'])
      this.load.spritesheet('surface-' + id, '/assets/surfaces/' + id + '.webp', { frameWidth: 320, frameHeight: 320 });
    const air = vehicles[surfaces[this.level - 1].vehicle].lift > 0;
    this.load.image('surface-flow', '/assets/surfaces/flow-' + this.level + '.webp');
    this.load.spritesheet('surface-scenery', '/assets/surfaces/scenery.webp', { frameWidth: 256, frameHeight: 256 });
    this.load.spritesheet(
      'surface-vehicle',
      air ? '/assets/surfaces/profiles.webp' : '/assets/surfaces/rovers.webp',
      air ? { frameWidth: 256, frameHeight: 160 } : { frameWidth: 400, frameHeight: 400 }
    );
  }
  create(entry: Entry) {
    const layer = this.layer!;
    layer.replaceChildren();
    if (!this.level) {
      audioManager.startMusic('ambient');
      this.closeAtlas = planetaryAtlas(
        layer,
        entry.focus ?? 1,
        (level, origin) => this.scene.restart({ level, origin }),
        () => this.scene.start('Menu')
      );
      return;
    }
    const exit = () => (entry.bay ? this.scene.start('PlanetIntermission') : this.scene.restart({ focus: this.level }));
    if (assets.some((key) => !this.textures.exists(key))) {
      layer.append(
        h(
          'div',
          { className: 'ui-modal' },
          h(
            'div',
            { className: 'field__panel' },
            'Surface unavailable',
            key('Try again', () => this.scene.restart(entry)),
            key('Return', exit)
          )
        )
      );
      return;
    }
    this.trip = expedition(this, layer, this.level, this.hull, !!entry.origin, !!entry.bay, exit);
  }
  update(_time: number, delta: number) {
    this.trip?.update(Math.min(100, delta) / 1000);
  }
  private cleanup() {
    this.trip?.destroy();
    this.trip = undefined;
    this.closeAtlas?.();
    this.closeAtlas = undefined;
    this.layer?.remove();
    this.layer = undefined;
    audioManager.speech.stop();
    for (const key of this.release) if (this.textures.exists(key)) this.textures.remove(key);
    this.release = [];
  }
}
