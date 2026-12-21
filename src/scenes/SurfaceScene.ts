import type { SurfaceContext } from './surface/visit';
import { destinations, surfaceUrl, surfaceIntegrity } from '@/config/destinations';
import { readAtlas } from '@/config/atlas';
import type { AtlasFeature } from './surface/atlasFilm';
import { getVisualQualityProfile } from '@/config/visualQuality';
import Phaser from 'phaser';
import { getSelectedShipHull, type ShipHullId } from '@/config/shipHulls';
import { speciesUrl } from './surface/wildlife';
import { surfaces } from '@/config/surfaces';
import { audioManager } from '@/systems/AudioManager';
import { getPlayerState } from '@/systems/PlayerState';
import { h, mountUiLayer } from '@/ui/dom';
import { rebindSceneLifecycleHandlers } from '@/utils/sceneLifecycle';
import { queueFilm } from './passage/vista';
import { detailedVehicles, grotto, plateUrl, plates, skyWidth } from './surface/plates';
import { fieldPanel, key } from './surface/key';
import { pausedCanvas } from './shared/pausedCanvas';
import { catalogue } from './shared/catalogue';
import { planetaryAtlas } from './surface/atlas';
import { queuePlanetPortrait, getPlanetPortraitKey } from './planetIntermission/planetPortraits';
import { queueWeather } from '@/systems/weather/weather';
import { SECTOR_PATHS } from '@/config/flightPaths';
import { requiredAssets } from './surface/requiredAssets';
import type { Region } from '@/config/regions';
import { navigation, type Weather } from './surface/navigation';
import { getBackgroundMotion } from '@/config/motionSettings';
import { prefersReducedMotion } from '@/utils/device';
import './surface/surface.css';
import './surface/hud.css';
import './surface/driving.css';
import './surface/atlas.css';
import './surface/panels.css';
import './surface/cinematics.css';

interface Entry {
  retries?: number;
  standard?: boolean;
  bay?: boolean;
  orbit?: boolean;
  initial?: Region;
  region?: Region;
  elapsed?: number;
  weather?: Weather;
  level?: number;
  focus?: number;
  feature?: AtlasFeature;
}
// Fetch the requested code alongside the artwork. Only create() can
// mount it after the catalogue and all required textures are ready.
async function loadPlayback({ feature, region, weather, bay, orbit }: Entry) {
  if (feature) {
    const { atlasFilm } = await import('./surface/atlasFilm');
    return (context: SurfaceContext) => atlasFilm(context, feature);
  }
  if (region === undefined || !weather) return;
  const { expedition } = await import('./surface/expedition');
  return (context: SurfaceContext) => expedition({ ...context, region, weather, run: !!(bay || orbit) });
}

/** A surface visit owns its own clock and textures. It never advances the campaign. */
export class SurfaceScene extends Phaser.Scene {
  private layer?: HTMLElement;
  private trip?: { update(dt: number): void; destroy(): void };
  private playback?: Promise<Awaited<ReturnType<typeof loadPlayback>> | Error>;
  private closeAtlas?: () => void;
  private hull!: ShipHullId;
  private level = 0;
  private landing: Region = 0;
  private choosing = false;
  private detailed = false;
  private feature?: AtlasFeature;
  private assets: string[] = [];
  private release: string[] = [];
  private carry: string[] = [];
  constructor() {
    super({ key: 'Surface', loader: { maxRetries: 2 } });
  }

  init(entry: Entry) {
    const state = getPlayerState(this.registry);
    const run = entry.bay || entry.orbit;
    this.level = run ? state.level : (entry.level ?? 0);
    this.feature = entry.feature;
    this.detailed = !entry.standard && !entry.feature && !!this.level && skyWidth(this) > 1776;
    this.landing = entry.region ?? 0;
    this.choosing = !!this.level && !entry.feature && entry.region === undefined;
    this.hull = run ? (state.hull ?? 'vanguard') : getSelectedShipHull();
    this.layer = mountUiLayer();
    this.layer.classList.add('field');
    if (this.level && !this.choosing && surfaces.length)
      this.playback = loadPlayback(entry).catch((error: Error) => error);
    rebindSceneLifecycleHandlers(this, { onShutdown: this.cleanup, context: this });
  }
  preload() {
    if (surfaceUrl && !surfaces.length) {
      this.layer?.append(h('p', { className: 'field__loading', role: 'status' }, 'Charting the route…'));
      return;
    }
    if (!this.level) return;
    if (this.choosing) {
      for (const key of ['passage', 'harbour', 'passage-' + this.hull])
        if (!this.textures.exists(key)) this.release.push(key);
      queueFilm(this, this.hull);
      if (queuePlanetPortrait(this, this.level)) this.release.push(getPlanetPortraitKey(this.level));
      const key = 'weather-' + SECTOR_PATHS[this.level - 1].weather.field;
      if (!this.textures.exists(key)) {
        this.release.push(key);
        queueWeather(this, this.level);
      }
      audioManager.flight.prepare('descent');
      return;
    }
    this.layer?.append(h('p', { className: 'field__loading', role: 'status' }, 'Preparing descent…'));
    const world = surfaces[this.level - 1];
    this.assets = requiredAssets(world, this.hull, this.feature);
    this.release = [
      ...this.assets,
      'surface-cyclones',
      'surface-species',
      'surface-viaduct',
      'surface-ferry',
      'surface-return',
      'surface-ground',
      'surface-wheel',
      'passage',
      'harbour',
      'passage-' + this.hull,
    ].filter((key) => !this.textures.exists(key));
    this.release.push(...this.carry);
    this.carry = [];
    queueFilm(this, this.hull);
    if (this.feature === 'echo' && this.hull !== 'oriole') {
      if (!this.textures.exists('passage-oriole')) this.release.push('passage-oriole');
      queueFilm(this, 'oriole');
    }
    this.release.push(...plates);
    this.load.image(plates[this.landing], plateUrl(this.level, this.landing));
    this.load.image('surface-air', '/assets/regions/atmosphere.webp');
    this.load.image('surface-flow', '/assets/regions/flow-' + this.level + '.webp');
    for (const id of ['relics', 'monuments']) {
      if (this.assets.includes('surface-' + id))
        this.load.spritesheet('surface-' + id, '/assets/surfaces/' + id + '.webp', {
          frameWidth: 320,
          frameHeight: 320,
        });
    }
    for (const id of ['stone', 'crystal', 'rail', 'escapement'])
      if (this.assets.includes('surface-' + id)) this.load.image('surface-' + id, '/assets/surfaces/' + id + '.webp');
    if (!this.feature || this.feature === 'replay') {
      if (world.event === 'leviathan') this.load.image('surface-cyclones', '/assets/regions/cyclones.webp');
      this.load.spritesheet('surface-species', speciesUrl(world), world.speciesFrame);
    }
    if (this.feature) return;
    if (world.event === 'shoal' && readAtlas().chapters[this.level - 1].wonder)
      this.load.spritesheet('surface-ferry', '/assets/surfaces/ferry.webp', { frameWidth: 384, frameHeight: 192 });
    if (this.assets.includes('surface-coaches'))
      this.load.spritesheet('surface-coaches', '/assets/surfaces/coaches.webp', { frameWidth: 1280, frameHeight: 76 });
    if (this.assets.includes('surface-grotto')) {
      const closeUp = this.detailed && skyWidth(this) === 4096;
      this.load.image('surface-grotto', closeUp ? '/assets/hd/grotto.webp' : grotto);
    }
    const material = this.detailed && skyWidth(this) >= 3072 ? '/assets/hd/terrain/' : '/assets/materials/';
    this.load.image('surface-basalt', material + world.event + '.webp');
    if (world.vehicle !== 'Skimming' && getVisualQualityProfile().tier !== 'low') {
      this.release.push('surface-normal');
      this.load.image('surface-normal', material + world.event + '-normal.webp');
    }
    const profile = 'profile-' + this.hull;
    const detailed = this.detailed && detailedVehicles(this.game.canvas);
    const directory = detailed ? '/assets/hd/' : '/assets/surfaces/';
    this.load.image(profile, directory + profile + '.webp');
    if (this.assets.includes('surface-vehicle')) {
      this.load.image('surface-gear', directory + 'gear.webp');
      const side = detailed ? 800 : 400;
      this.load.spritesheet('surface-vehicle', directory + 'rovers.webp', { frameWidth: side, frameHeight: side });
    }
  }
  create(entry: Entry) {
    const layer = this.layer!;
    if (!this.playback && surfaces.length) layer.replaceChildren();
    const exit = () => {
      if (entry.orbit) {
        this.scene.wake('Passage');
        this.scene.stop();
      } else if (entry.bay) this.scene.start('PlanetIntermission');
      else if (this.level) this.scene.restart({ focus: this.level });
      else this.scene.start('Menu', { focus: 'atlas' });
    };
    const unavailable = (part: string, error: unknown) => {
      console.error(import.meta.url, this.level, this.landing, part, error);
      const retries = entry.retries ?? 0;
      const actions = [key(entry.orbit ? 'Return to orbit' : entry.bay ? 'Return to bay' : 'Return', exit)];
      if (retries < 2)
        actions.unshift(
          key('Try again', () => this.scene.restart({ ...entry, retries: retries + 1 }), 'ui-btn--primary')
        );
      const panel = fieldPanel('Surface unavailable', [h('p', {}, part + ' could not be loaded.'), ...actions]);
      layer.replaceChildren(h('div', { className: 'ui-modal' }, panel));
      panel.onkeydown = (event) => {
        if (event.code === 'Escape' && !event.repeat) exit();
      };
      actions[0].focus();
    };
    if (surfaceUrl && !surfaces.length) {
      // A stale or incomplete response fails before any shared table changes.
      void catalogue(surfaceUrl, surfaceIntegrity).then(
        (data: typeof destinations) => {
          if (this.layer !== layer) return;
          for (const key of Object.keys(destinations) as (keyof typeof destinations)[])
            Object.assign(destinations[key], data[key]);
          this.scene.restart({ ...entry, retries: 0 });
        },
        (error) => {
          if (this.layer === layer) unavailable('Map', error);
        }
      );
      return;
    }
    if (!this.level) {
      audioManager.startMusic('ambient');
      const canvas = pausedCanvas(this);
      const close = planetaryAtlas(
        layer,
        entry.focus ?? 1,
        this.hull,
        (level, feature) => {
          canvas.resume();
          this.scene.restart({ level, feature });
        },
        () => {
          canvas.resume();
          this.scene.start('Menu', { focus: 'atlas' });
        }
      );
      this.closeAtlas = () => {
        canvas.destroy();
        close();
      };
      canvas.pause(true);
      return;
    }
    const run = !!(entry.bay || entry.orbit);
    if (this.choosing) {
      this.cameras.main.setBackgroundColor('#030c19');
      this.trip = navigation(
        this,
        layer,
        this.level,
        run ? getPlayerState(this.registry) : undefined,
        entry.elapsed,
        (region, weather) => {
          // Keep the selected hull alive across the camera cut and release it on departure.
          this.carry = this.release.filter((key) => key.startsWith('passage') || key === 'harbour');
          this.release = this.release.filter((key) => !this.carry.includes(key));
          this.scene.restart({ ...entry, region, weather });
        },
        exit,
        entry.initial,
        this.hull
      );
      return;
    }
    const missing = [...this.assets, plates[this.landing]].filter((key) => !this.textures.exists(key));
    if (missing.length) {
      if (this.detailed && missing.some((key) => /^(profile-|surface-(gear|vehicle|basalt|grotto)$)/.test(key))) {
        this.scene.restart({ ...entry, standard: true });
        return;
      }
      return unavailable('Artwork', missing);
    }
    if (this.textures.exists('surface-normal')) {
      // Keep the normal optional. Transfer its uploaded source to the material
      // instead of asking setDataSource to allocate and upload a second copy.
      const material = this.textures.get('surface-basalt');
      const normal = this.textures.get('surface-normal').source.pop()!;
      normal.texture = material;
      material.dataSource[0] = normal;
      this.textures.remove('surface-normal');
    }
    // A restart replaces the layer, so a late import cannot attach to a new visit.
    void this.playback!.then((start) => {
      if (this.layer !== layer) return;
      layer.replaceChildren();
      if (typeof start !== 'function') return unavailable('Landing code', start);
      this.trip = start({
        scene: this,
        layer,
        level: this.level,
        hull: this.hull,
        exit,
        still: prefersReducedMotion() || getBackgroundMotion() === 'still',
      });
    });
  }
  update(_time: number, delta: number) {
    this.trip?.update(Math.min(100, delta) / 1000);
  }
  private cleanup() {
    this.trip?.destroy();
    this.trip = undefined;
    this.playback = undefined;
    this.closeAtlas?.();
    this.closeAtlas = undefined;
    this.layer?.remove();
    this.layer = undefined;
    audioManager.speech.stop();
    for (const key of this.release) if (this.textures.exists(key)) this.textures.remove(key);
    this.release = [];
  }
}
