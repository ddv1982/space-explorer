import type { SurfaceContext } from './surface/visit';
import { destinations, surfaceUrl, surfaceIntegrity } from '@/config/destinations';
import type { AtlasFeature } from './surface/atlasFilm';
import Phaser from 'phaser';
import { getSelectedShipHull, type ShipHullId } from '@/config/shipHulls';
import { surfaces } from '@/config/surfaces';
import { audioManager } from '@/systems/AudioManager';
import { getPlayerState } from '@/systems/PlayerState';
import { h, mountUiLayer } from '@/ui/dom';
import { rebindSceneLifecycleHandlers } from '@/utils/sceneLifecycle';
import { skyWidth } from './surface/plates';
import { drawable, requestWonder } from './surface/wonders/wonder';
import { landingRecovery, type Visit } from './surface/recovery';
import { moduleRequest } from './shared/moduleRequest';
import { pausedCanvas } from './shared/pausedCanvas';
import { catalogue } from './shared/catalogue';
import { planetaryAtlas } from './surface/atlas';
import { surfaceAssets } from './surface/surfaceAssets';
import { hasStandardVersion } from './surface/requiredAssets';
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

interface Entry extends Visit {
  standard?: boolean;
  initial?: Region;
  region?: Region;
  elapsed?: number;
  weather?: Weather;
  level?: number;
  focus?: number;
  feature?: AtlasFeature | 'visitor';
}
const film = moduleRequest(() => import('./surface/atlasFilm'), 3);
const drive = moduleRequest(() => import('./surface/expedition'), 3);

async function loadPlayback({ feature, region, weather, bay, orbit }: Entry, level: number, signal: AbortSignal) {
  if (feature === 'visitor') {
    const [{ replayVisitor }, living] = await Promise.all([drive(signal), requestWonder(surfaces[level - 1], signal)]);
    if (!living) throw Error('Encounter unavailable');
    return (context: SurfaceContext) => {
      const { gl } = context.scene.renderer as Phaser.Renderer.WebGL.WebGLRenderer;
      if (drawable(gl, living)) return replayVisitor(context, living);
    };
  }
  if (feature) {
    const { atlasFilm } = await film(signal);
    return (context: SurfaceContext) => atlasFilm(context, feature);
  }
  if (region === undefined || !weather) return;
  const wonder = requestWonder(surfaces[level - 1], signal);
  const { expedition } = await drive(signal);
  return (context: SurfaceContext) =>
    expedition({ ...context, region, weather, wonder, signal, run: !!(bay || orbit) });
}

/** A surface visit owns its own clock and textures. It never advances the campaign. */
export class SurfaceScene extends Phaser.Scene {
  private layer?: HTMLElement;
  private recovery!: ReturnType<typeof landingRecovery>;
  private trip?: { update(dt: number): void; destroy(): void };
  private playback?: Promise<Awaited<ReturnType<typeof loadPlayback>> | Error>;
  private closeAtlas?: () => void;
  private hull!: ShipHullId;
  private level = 0;
  private landing: Region = 0;
  private choosing = false;
  private detailed = false;
  private feature?: Entry['feature'];
  private readonly art = surfaceAssets(this);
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
    this.recovery = landingRecovery(this, this.layer, entry, () => this.exit(entry));
    if (this.level && !this.choosing && surfaces.length)
      this.playback = loadPlayback(entry, this.level, this.recovery.signal).catch((error: Error) => error);
    rebindSceneLifecycleHandlers(this, { onShutdown: this.cleanup, context: this });
  }
  preload() {
    if (surfaceUrl && !surfaces.length) {
      this.layer?.append(h('p', { className: 'field__loading', role: 'status' }, 'Charting the route…'));
      return;
    }
    if (!this.level) return;
    if (this.choosing) {
      this.art.picker(this.level, this.hull);
      audioManager.flight.prepare('descent');
      return;
    }
    const replay = this.feature === 'visitor';
    this.layer?.append(
      h('p', { className: 'field__loading', role: 'status' }, replay ? 'Preparing encounter…' : 'Preparing descent…')
    );
    this.art.queue(
      this.level,
      this.hull,
      this.feature === 'visitor' ? undefined : this.feature,
      this.landing,
      this.detailed
    );
  }
  private exit(entry: Entry) {
    if (entry.orbit) {
      this.scene.wake('Passage');
      this.scene.stop();
    } else if (entry.bay) this.scene.start('PlanetIntermission');
    else if (this.level) this.scene.restart({ focus: this.level });
    else this.scene.start('Menu', { focus: 'atlas' });
  }
  create(entry: Entry) {
    const layer = this.layer!;
    const { signal, finish, fail } = this.recovery;
    const unavailable = (part: string, error: unknown) => {
      console.error(import.meta.url, this.level, this.landing, part, error);
      fail(part, error);
    };
    const exit = () => this.exit(entry);
    if (signal.aborted) return exit();
    if (surfaceUrl && !surfaces.length) {
      // A stale or incomplete response fails before any shared table changes.
      void catalogue(surfaceUrl, surfaceIntegrity, signal).then(
        (data: typeof destinations) => {
          if (signal.aborted) return;
          for (const key of Object.keys(destinations) as (keyof typeof destinations)[])
            Object.assign(destinations[key], data[key]);
          this.scene.restart(entry);
        },
        (error) => {
          if (!signal.aborted) unavailable('Map', error);
        }
      );
      return;
    }
    if (!this.playback) {
      finish();
      layer.replaceChildren();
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
          this.art.handoff();
          this.scene.restart({ ...entry, region, weather });
        },
        exit,
        entry.initial,
        this.hull
      );
      return;
    }
    const missing = this.art.prepare(this.landing);
    if (missing.length) {
      if (this.detailed && missing.some(hasStandardVersion)) {
        this.scene.restart({ ...entry, standard: true });
        return;
      }
      return unavailable('Artwork', missing);
    }
    void this.playback!.then((start) => {
      if (signal.aborted) return;
      finish();
      layer.replaceChildren();
      if (typeof start !== 'function')
        return unavailable(entry.feature === 'visitor' ? 'Encounter' : 'Landing code', start);
      this.trip = start({
        scene: this,
        layer,
        level: this.level,
        hull: this.hull,
        exit,
        still: prefersReducedMotion() || getBackgroundMotion() === 'still',
      });
      if (!this.trip) this.recovery.unsupported();
    });
  }
  update(_time: number, delta: number) {
    this.trip?.update(Math.min(100, delta) / 1000);
  }
  private cleanup() {
    this.recovery.destroy();
    this.trip?.destroy();
    this.trip = undefined;
    this.playback = undefined;
    this.closeAtlas?.();
    this.closeAtlas = undefined;
    this.layer?.remove();
    this.layer = undefined;
    audioManager.speech.stop();
    this.art.release();
  }
}
