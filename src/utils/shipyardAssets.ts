import { fleetCatalog } from '@/config/fleetCatalog';
import Phaser from 'phaser';
import { getVisualQualityProfile } from '@/config/visualQuality';
import { setLogicalFrameSize } from './generatedTexture';
import { showLoadRetry } from '../ui/loadRetry';
import {
  isAlternateHull,
  shipyardFor,
  SPRITE_DENSITY,
  restingFrame,
  sheetLayout,
  shipyardAssetUrl,
  type ShipyardSpriteSpec,
} from '../config/shipyardSprites';

export function deckShipyard(hull = 'vanguard', ...extras: string[]) {
  return fleetCatalog.sprites.filter(
    (sprite) =>
      sprite.file === 'player' || sprite.file === hull || sprite.key === 'transit' || extras.includes(sprite.key)
  );
}

function combatAtlasSheet(sprite: ShipyardSpriteSpec) {
  return !sprite.key.startsWith('boss-') && !isAlternateHull(sprite);
}

export function queueShipyardAssets(scene: Phaser.Scene, roster = shipyardFor()) {
  const { normalMapLighting } = getVisualQualityProfile();
  // Removing even one packed sheet destroys the source shared by the entire fleet.
  for (const old of fleetCatalog.sprites) {
    if (combatAtlasSheet(old)) continue;
    if (!roster.includes(old) && scene.textures.exists(old.key)) scene.textures.remove(old.key);
  }
  for (const sprite of roster) {
    if (scene.textures.exists(sprite.key)) continue;
    const layout = sheetLayout(sprite, SPRITE_DENSITY);
    scene.load.spritesheet({
      key: sprite.key,
      url: shipyardAssetUrl(sprite.file),
      normalMap: normalMapLighting ? shipyardAssetUrl(sprite.file, true) : undefined,
      frameConfig: { frameWidth: layout.frameWidth, frameHeight: layout.frameHeight },
    });
  }
  return roster;
}

const COMBAT_ATLAS_KEY = 'shipyard-combat-atlas';
const COMBAT_ATLAS_SIZE = 2048;
const COMBAT_ATLAS_PAD = 4;

/**
 * Packs all permanent non-boss shipyard sheets into a shared albedo atlas and optional lighting atlas
 * while preserving every existing texture key, frame name, logical size and resolution.
 * Because Phaser 4 lit batching keys on (glTexture, normalGlTexture), all lit combat sprites share
 * one single WebGL draw call.
 */
function packShipyardCombatAtlas(scene: Phaser.Scene, roster: typeof fleetCatalog.sprites, lit: boolean): void {
  if (typeof document === 'undefined') return;
  if (!(scene.renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer)) return;
  // Only a fully validated flight roster can seal the one-time atlas.
  const entries = fleetCatalog.sprites.filter(combatAtlasSheet);
  if (!entries.every((sprite) => roster.includes(sprite))) return;

  const sorted = [...entries].sort((a, b) => b.height - a.height || b.width * b.frames - a.width * a.frames);
  const placements: Array<{
    sprite: (typeof fleetCatalog.sprites)[number];
    x: number;
    y: number;
    layout: ReturnType<typeof sheetLayout>;
  }> = [];
  let cursorX = COMBAT_ATLAS_PAD;
  let cursorY = COMBAT_ATLAS_PAD;
  let rowHeight = 0;

  for (const sprite of sorted) {
    const layout = sheetLayout(sprite, SPRITE_DENSITY);
    if (cursorX + layout.sheetWidth + COMBAT_ATLAS_PAD > COMBAT_ATLAS_SIZE) {
      cursorX = COMBAT_ATLAS_PAD;
      cursorY += rowHeight + COMBAT_ATLAS_PAD;
      rowHeight = 0;
    }
    if (cursorY + layout.sheetHeight + COMBAT_ATLAS_PAD > COMBAT_ATLAS_SIZE) return;
    placements.push({ sprite, x: cursorX, y: cursorY, layout });
    cursorX += layout.sheetWidth + COMBAT_ATLAS_PAD;
    rowHeight = Math.max(rowHeight, layout.sheetHeight);
  }

  function atlasLayer() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = COMBAT_ATLAS_SIZE;
    return canvas.getContext('2d');
  }
  const albedoCtx = atlasLayer();
  const normalCtx = lit ? atlasLayer() : null;
  if (!albedoCtx || (lit && !normalCtx)) return;

  for (const { sprite, x, y } of placements) {
    const tex = scene.textures.get(sprite.key);
    const albedoImg = tex.source[0]?.image as CanvasImageSource | undefined;
    if (!albedoImg) return;
    albedoCtx.drawImage(albedoImg, x, y);
    if (normalCtx) {
      const normalImg = tex.dataSource[0]?.image as CanvasImageSource | undefined;
      if (!normalImg) return;
      normalCtx.drawImage(normalImg, x, y);
    }
  }

  const atlas = scene.textures.create(COMBAT_ATLAS_KEY, albedoCtx.canvas, COMBAT_ATLAS_SIZE, COMBAT_ATLAS_SIZE);
  if (!atlas) return;
  atlas.add('__BASE', 0, 0, 0, COMBAT_ATLAS_SIZE, COMBAT_ATLAS_SIZE);
  if (normalCtx) atlas.setDataSource(normalCtx.canvas);
  const sharedAlbedo = atlas.source[0];
  const sharedNormal = atlas.dataSource[0];
  if (!sharedAlbedo || (lit && !sharedNormal)) {
    scene.textures.remove(COMBAT_ATLAS_KEY);
    return;
  }
  sharedAlbedo.resolution = SPRITE_DENSITY;
  if (sharedNormal) sharedNormal.resolution = SPRITE_DENSITY;

  for (const { sprite, x, y, layout } of placements) {
    const tex = scene.textures.get(sprite.key);
    const oldAlbedo = tex.source[0];
    const oldNormal = tex.dataSource[0];
    tex.source[0] = sharedAlbedo;
    if (sharedNormal) tex.dataSource[0] = sharedNormal;
    for (let index = 0; index < sprite.frames; index += 1) {
      const frame = tex.get(String(index));
      frame.source = sharedAlbedo;
      frame.setCutPosition(x + index * layout.frameWidth, y);
    }
    const baseFrame = tex.get('__BASE');
    if (baseFrame) {
      baseFrame.source = sharedAlbedo;
      baseFrame.setCutPosition(x, y);
    }
    for (const frame of Object.values(tex.frames)) {
      if (frame.source !== sharedAlbedo) frame.source = sharedAlbedo;
    }
    if (oldAlbedo && oldAlbedo !== sharedAlbedo) oldAlbedo.destroy();
    if (oldNormal && oldNormal !== sharedNormal) oldNormal.destroy();
  }
}

/**
 * Validates every sheet and maps each frame to its logical size: Phaser renders the physical cut at
 * source density, while bounds and Arcade bodies use the logical trim dimensions.
 */
function registerShipyardFrames(scene: Phaser.Scene, roster: typeof fleetCatalog.sprites): boolean {
  const { normalMapLighting } = getVisualQualityProfile();
  const packed = scene.textures.exists(COMBAT_ATLAS_KEY);
  let ready = true;
  for (const sprite of roster) {
    if (!scene.textures.exists(sprite.key)) {
      ready = false;
      continue;
    }
    if (packed && combatAtlasSheet(sprite)) continue;
    const texture = scene.textures.get(sprite.key);
    const layout = sheetLayout(sprite, SPRITE_DENSITY);
    const frames = Array.from({ length: sprite.frames }, (_, index) =>
      texture.has(String(index)) ? texture.get(index) : null
    );
    // A larger wrong image still slices into correctly sized frames, so check the whole sheet too.
    const source = texture.source[0];
    const valid =
      source?.width === layout.sheetWidth &&
      source.height === layout.sheetHeight &&
      (!normalMapLighting || texture.dataSource.length > 0) &&
      frames.every((frame) => frame?.cutWidth === layout.frameWidth && frame.cutHeight === layout.frameHeight);
    if (!valid) {
      scene.textures.remove(sprite.key);
      ready = false;
      continue;
    }
    setLogicalFrameSize(
      texture,
      sprite.density ?? SPRITE_DENSITY,
      sprite.width,
      sprite.height,
      frames as Phaser.Textures.Frame[]
    );
    // A bank sheet defaults to its level frame so an unspecified frame never shows a banked pose.
    texture.firstFrame = String(restingFrame(sprite));
  }
  if (ready && !packed) packShipyardCombatAtlas(scene, roster, normalMapLighting);
  return ready;
}

export function finishShipyardLoading(scene: Phaser.Scene, roster = shipyardFor()): boolean {
  if (registerShipyardFrames(scene, roster)) return true;

  showLoadRetry(scene, 'Artwork');
  return false;
}
