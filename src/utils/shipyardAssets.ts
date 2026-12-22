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

/** Everything that flies in formation with the pilot, including the fittings bolted onto a hull. Rocks keep their size. */
const isFleet = (sprite: ShipyardSpriteSpec) =>
  (!!sprite.makes && sprite.key !== 'asteroid-texture') ||
  sprite.key.endsWith('-ship') ||
  ['korven', 'magpie-texture', 'tether-texture', 'sleeper-texture', 'mirror-texture', 'fittings', 'refits'].includes(
    sprite.key
  );

/**
 * Draws the fleet larger than its hitboxes on a wide view. The quad follows source resolution and the trim
 * offset, while width, origin and Arcade bodies keep using the logical size.
 */
export function fitFleet({ textures }: Phaser.Scene, k: number) {
  for (const sprite of fleetCatalog.sprites) {
    if (!isFleet(sprite) || !textures.exists(sprite.key)) continue;
    const { width: w, height: h, frames } = sprite;
    const texture = textures.get(sprite.key);
    for (const source of [texture.source[0], texture.dataSource[0]]) if (source) source.resolution = SPRITE_DENSITY / k;
    for (let i = 0; i < frames; i++)
      texture.get(String(i)).setTrim(w, h, (w * (1 - k)) / 2, (h * (1 - k)) / 2, w * k, h * k);
  }
}

const COMBAT_ATLAS_KEY = 'shipyard-combat-atlas';

/** A second handle on one GPU texture, with its own resolution. */
function sameTexture(source: Phaser.Textures.TextureSource): Phaser.Textures.TextureSource {
  return Object.assign(Object.create(Object.getPrototypeOf(source)), source);
}

/** Which make's hostiles each texture manager holds. */
const makes = new WeakMap<Phaser.Textures.TextureManager, string>();

export function queueShipyardAssets(scene: Phaser.Scene, roster = shipyardFor()) {
  const { normalMapLighting } = getVisualQualityProfile();
  const make = roster.find((sprite) => sprite.makes)?.file;
  if (make) {
    // A new make shares every key with the last one, so the whole atlas is repacked.
    if ((makes.get(scene.textures) ?? make) !== make)
      for (const key of [
        ...fleetCatalog.sprites.filter(combatAtlasSheet).map((sprite) => sprite.key),
        COMBAT_ATLAS_KEY,
      ])
        if (scene.textures.exists(key)) scene.textures.remove(key);
    makes.set(scene.textures, make);
  }
  // Removing even one packed sheet destroys the source shared by the entire fleet.
  for (const old of fleetCatalog.sprites) {
    if (combatAtlasSheet(old)) continue;
    if (!roster.some((sprite) => sprite.key === old.key) && scene.textures.exists(old.key))
      scene.textures.remove(old.key);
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
  if (!entries.every(({ key }) => roster.some((sprite) => sprite.key === key))) return;

  const sorted = [...entries].sort((a, b) => b.height - a.height || b.width * b.frames - a.width * a.frames);
  const placements: Array<{
    sprite: (typeof fleetCatalog.sprites)[number];
    x: number;
    y: number;
    layout: ReturnType<typeof sheetLayout>;
  }> = [];
  // Tallest first, each sheet into the smallest gap that holds it. What stays free is cut into the
  // strip beside the sheet and the rest below.
  const room = COMBAT_ATLAS_SIZE - COMBAT_ATLAS_PAD;
  const gaps = [{ x: COMBAT_ATLAS_PAD, y: COMBAT_ATLAS_PAD, w: room, h: room }];
  for (const sprite of sorted) {
    const layout = sheetLayout(sprite, SPRITE_DENSITY);
    const w = layout.sheetWidth + COMBAT_ATLAS_PAD,
      h = layout.sheetHeight + COMBAT_ATLAS_PAD;
    const gap = gaps.filter((free) => free.w >= w && free.h >= h).sort((a, b) => a.w * a.h - b.w * b.h)[0];
    if (!gap) return;
    const { x, y } = gap;
    placements.push({ sprite, x, y, layout });
    gaps.push({ x: x + w, y, w: gap.w - w, h });
    gap.y += h;
    gap.h -= h;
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

  // The fleet draws at its own resolution from the same GPU textures, so it still batches with the rest.
  const fleetAlbedo = sameTexture(sharedAlbedo);
  const fleetNormal = sharedNormal && sameTexture(sharedNormal);

  for (const { sprite, x, y, layout } of placements) {
    const albedo = isFleet(sprite) ? fleetAlbedo : sharedAlbedo;
    const normal = isFleet(sprite) ? fleetNormal : sharedNormal;
    const tex = scene.textures.get(sprite.key);
    const oldAlbedo = tex.source[0];
    const oldNormal = tex.dataSource[0];
    tex.source[0] = albedo;
    if (normal) tex.dataSource[0] = normal;
    for (let index = 0; index < sprite.frames; index += 1) {
      const frame = tex.get(String(index));
      frame.source = albedo;
      frame.setCutPosition(x + index * layout.frameWidth, y);
    }
    const baseFrame = tex.get('__BASE');
    if (baseFrame) {
      baseFrame.source = albedo;
      baseFrame.setCutPosition(x, y);
    }
    for (const frame of Object.values(tex.frames)) {
      if (frame.source !== albedo) frame.source = albedo;
    }
    if (oldAlbedo && oldAlbedo !== albedo) oldAlbedo.destroy();
    if (oldNormal && oldNormal !== normal) oldNormal.destroy();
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
  if (registerShipyardFrames(scene, roster)) {
    // Menus and films compose ships by their exact size. Flight scales them up again.
    fitFleet(scene, 1);
    return true;
  }

  showLoadRetry(scene, 'Artwork');
  return false;
}
