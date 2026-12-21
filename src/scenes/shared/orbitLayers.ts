import Phaser from 'phaser';
import { getVisualQualityProfile } from '@/config/visualQuality';
import type { FlightPath } from '@/config/flightPaths';
import type { TerrainKind } from '@/config/levels/types';

type Layer =
  'atmosphere' | 'stellar-dust' | 'ring-arc' | 'ice-plane' | 'aurora' | 'plume' | 'eruption' | `nebula-${number}`;

export function queueOrbitLayer(scene: Phaser.Scene, key: Layer) {
  if (scene.textures.exists(key)) return;
  const hd =
    (key === 'ring-arc' || key === 'ice-plane') &&
    getVisualQualityProfile().tier !== 'low' &&
    Math.min(scene.game.canvas.width, scene.game.canvas.height) > 512 &&
    scene.renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer &&
    scene.renderer.getMaxTextureSize() >= 3072;
  const file = key === 'stellar-dust' ? 'dust' : key;
  scene.load.image(key, `/assets/planets/${file}${hd ? '-hd' : ''}.webp`);
}

export function queueFlightLayers(scene: Phaser.Scene, path: FlightPath, terrain: TerrainKind) {
  if (path.track === 'rings') queueOrbitLayer(scene, 'ice-plane');
  if (path.landmark === 'ash' || path.landmark === 'dust') queueOrbitLayer(scene, 'plume');
  if (terrain === 'aurora' || (terrain === 'calf' && path.landmark === 'aurora')) queueOrbitLayer(scene, 'aurora');
}

export function crossingLayers(level: number) {
  const layers: Layer[] = [];
  if ([2, 4, 7, 9, 11, 12].includes(level)) layers.push('ice-plane');
  if ([1, 7, 13].includes(level)) layers.push('aurora');
  return layers;
}
