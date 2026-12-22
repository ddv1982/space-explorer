import type Phaser from 'phaser';
import type { ShipHullId } from '@/config/shipHulls';
import type { Region } from '@/config/regions';
import { gates } from '@/config/gates';
import { verges } from '@/config/verges';
import { surfaces } from '@/config/surfaces';
import type { AtlasFeature } from './atlasFilm';
import { detailedVehicles, grotto, plateUrl, plates, skyWidth } from './plates';
import { requiredAssets } from './requiredAssets';
import { readAtlas } from '@/config/atlas';
import { getVisualQualityProfile } from '@/config/visualQuality';
import { speciesUrl } from './wildlife';
import { queueFilm } from '../passage/vista';
import { queuePlanetPortrait, getPlanetPortraitKey } from '../planetIntermission/planetPortraits';
import { queueWeather } from '@/systems/weather/weather';
import { SECTOR_PATHS } from '@/config/flightPaths';

/** One owner across scene restarts. Only the picker-to-landing cut carries textures forward. */
export function surfaceAssets(scene: Phaser.Scene) {
  let assets: string[] = [];
  let owned: string[] = [];
  let carry: string[] = [];
  const missing = (key: string) => !scene.textures.exists(key);
  return {
    picker(level: number, hull: ShipHullId) {
      for (const key of ['passage', 'harbour', 'passage-' + hull]) if (missing(key)) owned.push(key);
      queueFilm(scene, hull);
      if (queuePlanetPortrait(scene, level)) owned.push(getPlanetPortraitKey(level));
      const key = 'weather-' + SECTOR_PATHS[level - 1].weather.field;
      if (missing(key)) {
        owned.push(key);
        queueWeather(scene, level);
      }
    },
    handoff() {
      // Keep the selected hull alive across the camera cut and release it on departure.
      carry = owned.filter((key) => key.startsWith('passage') || key === 'harbour');
      owned = owned.filter((key) => !carry.includes(key));
    },
    queue(level: number, hull: ShipHullId, feature: AtlasFeature | undefined, landing: Region, detailedSky: boolean) {
      const world = surfaces[level - 1];
      assets = requiredAssets(world, hull, feature);
      owned = [
        ...assets,
        'surface-cyclones',
        'surface-species',
        'surface-viaduct',
        'surface-ferry',
        'surface-return',
        'surface-ground',
        'passage',
        'harbour',
        'passage-' + hull,
      ].filter(missing);
      owned.push(...carry);
      carry = [];
      queueFilm(scene, hull);
      if (feature === 'echo' && hull !== 'oriole') {
        if (missing('passage-oriole')) owned.push('passage-oriole');
        queueFilm(scene, 'oriole');
      }
      owned.push(...plates);
      scene.load.image(plates[landing], plateUrl(level, landing));
      scene.load.image('surface-air', '/assets/regions/atmosphere.webp');
      scene.load.image('surface-flow', '/assets/regions/flow-' + level + '.webp');
      for (const id of ['relics', 'monuments']) {
        if (assets.includes('surface-' + id))
          scene.load.spritesheet('surface-' + id, '/assets/surfaces/' + id + '.webp', {
            frameWidth: 320,
            frameHeight: 320,
          });
      }
      for (const id of ['stone', 'crystal', 'rail', 'escapement'])
        if (assets.includes('surface-' + id)) scene.load.image('surface-' + id, '/assets/surfaces/' + id + '.webp');
      if (!feature || feature === 'replay') {
        if (world.event === 'leviathan') scene.load.image('surface-cyclones', '/assets/regions/cyclones.webp');
        scene.load.spritesheet('surface-species', speciesUrl(world), world.speciesFrame);
      }
      if (feature) return;
      if (world.event === 'shoal' && readAtlas().chapters[level - 1].wonder)
        scene.load.spritesheet('surface-ferry', '/assets/surfaces/ferry.webp', { frameWidth: 384, frameHeight: 192 });
      if (assets.includes('surface-coaches'))
        scene.load.spritesheet('surface-coaches', '/assets/surfaces/coaches.webp', {
          frameWidth: 1024,
          frameHeight: 76,
        });
      if (assets.includes('surface-grotto')) {
        const closeUp = detailedSky && skyWidth(scene) === 4096;
        scene.load.image('surface-grotto', closeUp ? '/assets/hd/grotto.webp' : grotto);
      }
      const painted = getVisualQualityProfile().tier !== 'low';
      if (painted && verges[world.event]) {
        owned.push('surface-verge');
        scene.load.spritesheet('surface-verge', '/assets/verge/' + world.event + '.webp', {
          frameWidth: 320,
          frameHeight: 320,
        });
      }
      if (gates[world.event]?.parts) {
        owned.push('surface-gate-parts');
        scene.load.spritesheet('surface-gate-parts', '/assets/gates/' + world.event + '-parts-painted.webp', {
          frameWidth: 640,
          frameHeight: 640,
        });
      }
      if (gates[world.event]) {
        owned.push('surface-gate');
        scene.load.spritesheet('surface-gate', '/assets/gates/' + world.event + '-painted.webp', {
          frameWidth: 1024,
          frameHeight: 938,
        });
      }
      const material = detailedSky && skyWidth(scene) >= 3072 ? '/assets/hd/terrain/' : '/assets/materials/';
      scene.load.image('surface-basalt', material + world.event + '.webp');
      if (world.vehicle !== 'Skimming' && getVisualQualityProfile().tier !== 'low') {
        owned.push('surface-normal', 'surface-bank', 'surface-bank-normal');
        scene.load.image('surface-normal', material + world.event + '-normal.webp');
        const bank = (detailedSky && skyWidth(scene) >= 3072 ? '/assets/hd/ground/' : '/assets/ground/') + world.event;
        scene.load.image('surface-bank', bank + '.webp');
        scene.load.image('surface-bank-normal', bank + '-normal.webp');
      }
      const profile = 'profile-' + hull;
      const detailed = detailedSky && detailedVehicles(scene.game.canvas);
      const directory = detailed ? '/assets/hd/' : '/assets/surfaces/';
      scene.load.image(profile, directory + profile + '.webp');
      if (assets.includes('surface-vehicle')) {
        scene.load.image('surface-gear', directory + 'gear.webp');
        scene.load.image('surface-wheel', '/assets/surfaces/wheel.webp');
        const side = detailed ? 800 : 400;
        scene.load.spritesheet('surface-vehicle', directory + 'rovers.webp', { frameWidth: side, frameHeight: side });
      }
    },
    prepare(landing: Region) {
      const absent = [...assets, plates[landing]].filter(missing);
      if (absent.length) return absent;
      // Keep each normal optional. Transfer its uploaded source to the material
      // instead of asking setDataSource to allocate and upload a second copy.
      for (const [key, relief] of [
        ['surface-basalt', 'surface-normal'],
        ['surface-bank', 'surface-bank-normal'],
      ] as const) {
        if (missing(relief)) continue;
        if (missing(key)) {
          scene.textures.remove(relief);
          continue;
        }
        const material = scene.textures.get(key);
        const normal = scene.textures.get(relief).source.pop()!;
        normal.texture = material;
        material.dataSource[0] = normal;
        scene.textures.remove(relief);
      }
      return absent;
    },
    release() {
      for (const key of owned) if (scene.textures.exists(key)) scene.textures.remove(key);
      owned = [];
    },
  };
}
