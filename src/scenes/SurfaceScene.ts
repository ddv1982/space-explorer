import { undercarriage, gearFrames } from '@/config/undercarriage';
import type { AtlasFeature } from './surface/features';
import { getVisualQualityProfile } from '@/config/visualQuality';
import Phaser from 'phaser';
import { getSelectedShipHull, type ShipHullId, SHIP_HULL_IDS } from '@/config/shipHulls';
import { speciesUrl } from './surface/wildlife';
import { waterMotion } from '@/config/water';
import { surfaceShaders } from '@/config/surfaceShaders';
import { surfaces, vehicles, minerals, surfaceUrl, type Surface } from '@/config/surfaces';
import { audioManager } from '@/systems/AudioManager';
import { getPlayerState } from '@/systems/PlayerState';
import { h, mountUiLayer } from '@/ui/dom';
import { rebindSceneLifecycleHandlers } from '@/utils/sceneLifecycle';
import { queueFilm } from './passage/vista';
import { plateUrl, plates } from './surface/plates';
import { key } from './surface/key';
import { pausedCanvas } from './shared/pausedCanvas';
import { planetaryAtlas } from './surface/atlas';
import { queuePlanetPortrait, getPlanetPortraitKey } from './planetIntermission/planetPortraits';
import { queueWeather } from '@/systems/weather/weather';
import { SECTOR_PATHS } from '@/config/flightPaths';
import { trails } from '@/config/trails';
import { sights } from '@/config/sights';
import { regions, type Region } from '@/config/regions';
import { navigation, type Weather } from './surface/navigation';
import { expedition } from './surface/expedition';
import './surface/surface.css';
import './surface/hud.css';
import './surface/driving.css';
import './surface/atlas.css';
import './surface/panels.css';
import './surface/cinematics.css';

// Like the campaign catalogue, populate the runtime exports only after the
// complete versioned file is available. A failed transfer leaves nothing to undo.
function populate(
  data:
    | {
        surfaceShaders: typeof surfaceShaders;
        waterMotion: typeof waterMotion;
        surfaces: typeof surfaces;
        regions: typeof regions;
        sights: typeof sights;
        trails: typeof trails;
        vehicles: typeof vehicles;
        minerals: typeof minerals;
        undercarriage: typeof undercarriage;
        gearFrames: typeof gearFrames;
      }
    | undefined
) {
  if (
    !Array.isArray(data?.surfaces) ||
    !data.gearFrames?.ram ||
    !SHIP_HULL_IDS.every((id) => data.undercarriage?.[id]?.mass) ||
    !data.surfaceShaders?.ground ||
    !data.surfaceShaders.landmark ||
    !data.surfaceShaders.shadow ||
    !data.surfaceShaders.worldIds ||
    !data.surfaceShaders.firmament ||
    !data.surfaceShaders.landscape ||
    data.surfaces.length !== SECTOR_PATHS.length ||
    !data.surfaces.every(
      (world: (typeof surfaces)[number]) =>
        world?.history &&
        world.music?.lead?.length &&
        world.music.pulse?.length &&
        data.regions?.[world.event] &&
        data.waterMotion?.[world.event]?.length === 4 &&
        data.sights?.[world.event]?.length === 3 &&
        world.front?.result &&
        world.reply &&
        data.trails?.[world.event]?.steps?.length &&
        Array.isArray(data.trails[world.event].crests) &&
        data.trails[world.event].forks?.length === 2 &&
        data.trails[world.event].beat > 0 &&
        data.trails[world.event].relics?.length === 3 &&
        data.vehicles?.[world.vehicle] &&
        world.samples?.every((k) => data.minerals?.[k])
    )
  )
    return false;
  Object.assign(undercarriage, data.undercarriage);
  Object.assign(gearFrames, data.gearFrames);
  Object.assign(surfaceShaders, data.surfaceShaders);
  Object.assign(waterMotion, data.waterMotion);
  Object.assign(regions, data.regions);
  Object.assign(sights, data.sights);
  Object.assign(trails, data.trails);
  Object.assign(vehicles, data.vehicles);
  Object.assign(minerals, data.minerals);
  Object.assign(surfaces, data.surfaces);
  return true;
}

interface Entry {
  bay?: boolean;
  orbit?: boolean;
  initial?: Region;
  region?: Region;
  weather?: Weather;
  level?: number;
  focus?: number;
  feature?: AtlasFeature;
}
const skyAssets = ['surface-air', 'surface-flow'];
// Request only the sheets used by this visit. A journal thumbnail is a
// separate DOM image and never needs a GPU texture in the scene.
function requiredAssets(world: Surface, hull: ShipHullId, feature?: AtlasFeature) {
  if (feature === 'home' || feature === 'origin') return skyAssets;
  if (feature === 'echo') return [...skyAssets, 'surface-relics', 'surface-monuments'];
  const plan = trails[world.event];
  const sheets = [...skyAssets];
  if (world.event === 'gravity') sheets.push('surface-stone');
  if (world.event === 'sails') sheets.push('surface-monuments');
  if (!feature) {
    sheets.push('profile-' + hull, 'surface-basalt');
    if (!vehicles[world.vehicle].lift) sheets.push('surface-vehicle', 'surface-gear');
    if (world.event === 'beacon') sheets.push('surface-wreck');
    if (world.event === 'choir') sheets.push('surface-crystal');
    if (plan.landmark !== undefined)
      sheets.push(plan.relics[plan.landmark] < 6 ? 'surface-relics' : 'surface-monuments');
  }
  return [...new Set(sheets)];
}

/** A surface visit owns its own clock and textures. It never advances the campaign. */
export class SurfaceScene extends Phaser.Scene {
  private layer?: HTMLElement;
  private trip?: ReturnType<typeof expedition>;
  private closeAtlas?: () => void;
  private hull!: ShipHullId;
  private level = 0;
  private landing: Region = 0;
  private choosing = false;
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
    this.landing = entry.region ?? 0;
    this.choosing = !!this.level && !entry.feature && entry.region === undefined;
    this.hull = run ? (state.hull ?? 'vanguard') : getSelectedShipHull();
    this.layer = mountUiLayer();
    this.layer.classList.add('field');
    rebindSceneLifecycleHandlers(this, { onShutdown: this.cleanup, context: this });
  }
  preload() {
    if (surfaceUrl && !surfaces.length) {
      this.layer?.append(h('p', { className: 'field__loading', role: 'status' }, 'Charting the route…'));
      this.load.json('destinations', surfaceUrl);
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
    for (const id of ['relics', 'monuments']) {
      if (this.assets.includes('surface-' + id))
        this.load.spritesheet('surface-' + id, '/assets/surfaces/' + id + '.webp', {
          frameWidth: 320,
          frameHeight: 320,
        });
    }
    for (const id of ['stone', 'wreck', 'crystal'])
      if (this.assets.includes('surface-' + id)) this.load.image('surface-' + id, '/assets/surfaces/' + id + '.webp');
    if (!this.feature || this.feature === 'replay')
      this.load.spritesheet('surface-species', speciesUrl(world), { frameWidth: 256, frameHeight: 160 });
    if (this.feature) return;
    this.load.image('surface-basalt', '/assets/surfaces/basalt.webp');
    if (surfaces[this.level - 1].vehicle !== 'Skimming' && getVisualQualityProfile().tier !== 'low') {
      this.release.push('surface-normal');
      this.load.image('surface-normal', '/assets/regions/basalt-normal.webp');
    }
    const profile = 'profile-' + this.hull;
    this.load.image(profile, '/assets/surfaces/' + profile + '.webp');
    if (!vehicles[world.vehicle].lift) {
      this.load.image('surface-gear', '/assets/surfaces/gear.webp');
      this.load.spritesheet('surface-vehicle', '/assets/surfaces/rovers.webp', { frameWidth: 400, frameHeight: 400 });
    }
  }
  create(entry: Entry) {
    const layer = this.layer!;
    layer.replaceChildren();
    const exit = () => {
      if (entry.orbit) {
        this.scene.wake('Passage');
        this.scene.stop();
      } else if (entry.bay) this.scene.start('PlanetIntermission');
      else if (this.level) this.scene.restart({ focus: this.level });
      else this.scene.start('Menu');
    };
    const unavailable = () => {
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
    };
    if (surfaceUrl && !surfaces.length) {
      const data = this.cache.json.get('destinations');
      this.cache.json.remove('destinations');
      if (!populate(data)) return unavailable();
      return this.scene.restart(entry);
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
          this.scene.start('Menu');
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
        entry.weather,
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
      return unavailable();
    }
    if (this.textures.exists('surface-normal')) {
      const normal = this.textures.get('surface-normal');
      this.textures.get('surface-basalt').setDataSource(normal.getSourceImage() as HTMLImageElement);
      this.textures.remove('surface-normal');
    }
    const destination =
      entry.weather && entry.region !== undefined ? { region: entry.region, weather: entry.weather } : null;
    this.trip = expedition(this, layer, this.level, this.hull, run, exit, destination, entry.feature);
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
