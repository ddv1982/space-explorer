import type { SurfaceContext } from './surface/visit';
import { destinations, surfaceUrl, surfaceIntegrity } from '@/config/destinations';
import { readAtlas } from '@/config/atlas';
import type { AtlasFeature } from './surface/atlasFilm';
import { getVisualQualityProfile } from '@/config/visualQuality';
import Phaser from 'phaser';
import { getSelectedShipHull, type ShipHullId } from '@/config/shipHulls';
import { speciesUrl } from './surface/wildlife';
import { surfaces, vehicles, type Surface } from '@/config/surfaces';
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
import { trails } from '@/config/trails';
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

const skyAssets = ['surface-air', 'surface-flow'];
// Request only the sheets used by this visit. A journal thumbnail is a
// separate DOM image and never needs a GPU texture in the scene.
function requiredAssets(world: Surface, hull: ShipHullId, feature?: AtlasFeature) {
  if (feature === 'home' || feature === 'origin') return skyAssets;
  if (feature === 'echo') return [...skyAssets, 'surface-relics', 'surface-monuments'];
  const plan = trails[world.event];
  const sheets = [...skyAssets];
  if (world.event === 'leviathan') sheets.push('surface-cyclones');
  if (world.event === 'gravity') sheets.push('surface-stone');
  if (!feature) {
    sheets.push('profile-' + hull, 'surface-basalt');
    if (!vehicles[world.vehicle].lift) sheets.push('surface-vehicle', 'surface-gear');
    if (world.event === 'suns' || world.event === 'sails') sheets.push('surface-monuments');
    if (world.event === 'shoal') sheets.push('surface-grotto', 'surface-crystal');
    if (world.event === 'clock' || world.event === 'beacon') sheets.push('surface-rail', 'surface-coaches');
    if (world.event === 'clock') sheets.push('surface-escapement');
    if (world.event === 'choir') sheets.push('surface-crystal');
    if (plan.landmark !== undefined)
      sheets.push(plan.relics[plan.landmark] < 6 ? 'surface-relics' : 'surface-monuments');
  }
  return [...new Set(sheets)];
}

/** A surface visit owns its own clock and textures. It never advances the campaign. */
export class SurfaceScene extends Phaser.Scene {
  private layer?: HTMLElement;
  private trip?: { update(dt: number): void; destroy(): void };
  private playback?: ReturnType<typeof loadPlayback>;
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
    super({ key: 'Surface' });
  }

  init(entry: Entry) {
    const state = getPlayerState(this.registry);
    const run = entry.bay || entry.orbit;
    this.level = run ? state.level : (entry.level ?? 0);
    this.feature = entry.feature;
    this.detailed = !entry.standard && !entry.feature && !!this.level && skyWidth(this) > 1776;
    this.landing = entry.region ?? 0;
    this.choosing = !!this.level && !entry.feature && entry.region === undefined;
    if (this.level && !this.choosing && surfaces.length) this.playback = loadPlayback(entry).catch(() => undefined);
    this.hull = run ? (state.hull ?? 'vanguard') : getSelectedShipHull();
    this.layer = mountUiLayer();
    this.layer.classList.add('field');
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
    const loading = h('p', { className: 'field__loading', role: 'status' }, 'Preparing descent…');
    this.layer?.append(loading);
    const world = surfaces[this.level - 1];
    this.assets = requiredAssets(world, this.hull, this.feature);
    this.release = [
      ...this.assets,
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
    if (this.assets === skyAssets) return;
    if (this.assets.includes('surface-cyclones')) this.load.image('surface-cyclones', '/assets/regions/cyclones.webp');
    for (const id of ['relics', 'monuments']) {
      if (this.assets.includes('surface-' + id))
        this.load.spritesheet('surface-' + id, '/assets/surfaces/' + id + '.webp', {
          frameWidth: 320,
          frameHeight: 320,
        });
    }
    for (const id of ['stone', 'crystal', 'rail', 'escapement'])
      if (this.assets.includes('surface-' + id)) this.load.image('surface-' + id, '/assets/surfaces/' + id + '.webp');
    if (!this.feature || this.feature === 'replay')
      this.load.spritesheet('surface-species', speciesUrl(world), world.speciesFrame);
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
    if (surfaces[this.level - 1].vehicle !== 'Skimming' && getVisualQualityProfile().tier !== 'low') {
      this.release.push('surface-normal');
      this.load.image('surface-normal', material + world.event + '-normal.webp');
    }
    const profile = 'profile-' + this.hull;
    const detailed = this.detailed && detailedVehicles(this.game.canvas);
    const directory = detailed ? '/assets/hd/' : '/assets/surfaces/';
    this.load.image(profile, directory + profile + '.webp');
    if (!vehicles[world.vehicle].lift) {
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
    const unavailable = () => {
      const retry = key('Try again', () => this.scene.restart(entry), 'ui-btn--primary');
      const panel = fieldPanel('Surface unavailable', [retry, key('Return', exit)]);
      layer.replaceChildren(h('div', { className: 'ui-modal' }, panel));
      panel.onkeydown = (event) => {
        if (event.code === 'Escape' && !event.repeat) exit();
      };
      retry.focus();
    };
    if (surfaceUrl && !surfaces.length) {
      // A stale or incomplete response fails before any shared table changes.
      void catalogue(surfaceUrl, surfaceIntegrity).then(
        (data: typeof destinations) => {
          if (this.layer !== layer) return;
          for (const key of Object.keys(destinations) as (keyof typeof destinations)[])
            Object.assign(destinations[key], data[key]);
          this.scene.restart(entry);
        },
        () => {
          if (this.layer === layer) unavailable();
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
    if (!this.textures.exists(plates[this.landing]) || this.assets.some((key) => !this.textures.exists(key))) {
      if (
        this.detailed &&
        this.assets.some(
          (key) =>
            (key.startsWith('profile-') ||
              key === 'surface-gear' ||
              key === 'surface-vehicle' ||
              key === 'surface-basalt' ||
              key === 'surface-grotto') &&
            !this.textures.exists(key)
        )
      ) {
        this.scene.restart({ ...entry, standard: true });
        return;
      }
      return unavailable();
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
      if (!start) return unavailable();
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
