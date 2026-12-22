import { hullTint } from '@/config/mastery';
import Phaser from 'phaser';
import { engineJets } from '@/config/engineJets';
import {
  getSelectedShipHull,
  getShipHull,
  SHIP_HULL_IDS,
  type ShipHullId,
  type ShipHullSpec,
} from '@/config/shipHulls';
import { bankToFrame, PLAYER_SPRITE, shipyardAssetUrl } from '../../config/shipyardSprites';
import { getVisualQualityProfile } from '../../config/visualQuality';
import {
  PARTICLE,
  PARTICLE_ATLAS,
  generateEffectsParticleTextures,
} from '../../systems/effects/particleTextureFactory';
import { prefersReducedMotion } from '../../utils/device';

/** One slow bank sway from left to right and back. */
const SWAY_PERIOD_MS = 7200;
const BOB_PERIOD_MS = 2600;
/** One revolution of the key light around the hull. */
const ORBIT_PERIOD_MS = 9000;
/** The hangar portrait has 4.5 times the detail of the play sprite, in the same frame and pose. */
const PORTRAIT_WIDTH = 648;

const portraitKey = (id: ShipHullId) => 'deck-' + id;

export function queueHeroPortrait(scene: Phaser.Scene) {
  const chosen = getSelectedShipHull();
  // Only the ship on deck stays in memory.
  for (const id of SHIP_HULL_IDS)
    if (id !== chosen && scene.textures.exists(portraitKey(id))) scene.textures.remove(portraitKey(id));
  if (scene.textures.exists(portraitKey(chosen))) return;
  const url = shipyardAssetUrl('hangar-' + chosen);
  scene.load.image(
    portraitKey(chosen),
    getVisualQualityProfile().normalMapLighting ? [url, shipyardAssetUrl('hangar-' + chosen, true)] : url
  );
}

export interface MenuHero {
  update: (delta: number) => void;
  destroy: () => void;
}

interface HeroLights {
  key: Phaser.GameObjects.Light;
  engine: Phaser.GameObjects.Light;
}

/**
 * Real normal-mapped lighting for the hero: a warm key light orbits the hull so highlights roll across
 * its plates, and a hull-coloured engine light washes the tail.
 */
function lightHero(
  scene: Phaser.Scene,
  ship: Phaser.GameObjects.Image,
  shipHeight: number,
  tint: number
): HeroLights | null {
  // Low tier keeps the baked look, matching gameplay (no normal-map lighting, no dynamic lights).
  if (!getVisualQualityProfile().normalMapLighting || ship.texture.dataSource.length === 0) return null;
  scene.lights.enable();
  scene.lights.setAmbientColor(0x8c96a8);
  ship.setLighting(true);
  const key = scene.lights.addLight(ship.x, ship.y, shipHeight * 2.4, 0xfff0dc, 1.6);
  key.z = shipHeight * 0.9;
  const engine = scene.lights.addLight(ship.x, ship.y + shipHeight * 0.6, shipHeight * 0.9, tint, 1.2);
  engine.z = shipHeight * 0.3;
  return { key, engine };
}

/** Native size of the player ship frame (`player-ship`, 36×44 logical px). */
const SHIP_FRAME_HEIGHT = 44;
/** The hero needs half its height above its centre and 0.8 below it (engine plume). */
const HERO_FOOTPRINT = 1.3;
/** Below this, the hero ship would be too small to read and the band is left empty. */
const MIN_HERO_SHIP_HEIGHT = 64;

interface HeroPlan {
  x: number;
  y: number;
  shipHeight: number;
  scale: number;
}

/** Centres the hero in the band the HTML menu leaves for it, or returns null when the band is too short. */
export function placeMenuHero(
  band: { left: number; top: number; width: number; height: number },
  maxShipHeight: number
): HeroPlan | null {
  const shipHeight = Math.min(maxShipHeight, (band.height - 24) / HERO_FOOTPRINT);
  if (!(shipHeight >= MIN_HERO_SHIP_HEIGHT)) return null;
  return {
    x: band.left + band.width / 2,
    y: band.top + (band.height - shipHeight * HERO_FOOTPRINT) / 2 + shipHeight * 0.5,
    shipHeight,
    scale: shipHeight / SHIP_FRAME_HEIGHT,
  };
}

function glowImage(scene: Phaser.Scene, x: number, y: number, frame: string, tint: number) {
  return scene.add.image(x, y, PARTICLE_ATLAS, frame).setBlendMode(Phaser.BlendModes.ADD).setTint(tint).setDepth(10);
}

/** A white-hot flame core at every engine bell in a coloured plume, plus a trickle of exhaust, held to the ship's tail. */
function createHeroEngines(scene: Phaser.Scene, hero: HeroPlan, hull: ShipHullSpec) {
  const jets = engineJets(hull.id);
  const reach = Math.max(...jets.map(([, y]) => y));
  const flames = jets.map(() => glowImage(scene, hero.x, hero.y, PARTICLE.glow, hull.coreTint).setOrigin(0.5, 0.3));
  const plume = glowImage(scene, hero.x, hero.y, PARTICLE.glow, hull.engineTint).setOrigin(0.5, 0.25).setAlpha(0.55);
  const exhaust = scene.add
    .particles(hero.x, hero.y, PARTICLE_ATLAS, {
      frame: PARTICLE.glow,
      speedY: { min: hero.shipHeight * 0.8, max: hero.shipHeight * 1.3 },
      speedX: { min: -hero.shipHeight * 1.1, max: -hero.shipHeight * 0.8 },
      scale: { start: (hero.shipHeight / 64) * 0.16, end: 0 },
      alpha: { start: 0.7, end: 0 },
      lifespan: { min: 180, max: 340 },
      frequency: 28,
      blendMode: Phaser.BlendModes.ADD,
      color: [hull.coreTint, hull.engineTint, 0x081324],
    })
    .setDepth(10);
  return {
    objects: [...flames, plume, exhaust],
    exhaust,
    /** Places the engines at the ship's tail and returns it. */
    pose(ship: Phaser.GameObjects.Image, flicker: number) {
      const tailX = ship.x - Math.sin(ship.rotation) * hero.scale * reach;
      const tailY = ship.y + Math.cos(ship.rotation) * hero.scale * reach;
      flames.forEach((flame, index) => {
        const [x, y, size] = jets[index]!;
        const cos = Math.cos(ship.rotation) * hero.scale;
        const sin = Math.sin(ship.rotation) * hero.scale;
        flame
          .setPosition(ship.x + x * cos - y * sin, ship.y + x * sin + y * cos)
          .setDisplaySize(hero.shipHeight * 0.12 * size, hero.shipHeight * 0.34 * flicker * (0.45 + 0.55 * size))
          .setRotation(ship.rotation);
      });
      plume
        .setPosition(tailX, tailY)
        .setDisplaySize(hero.shipHeight * 0.34, hero.shipHeight * 0.8 * flicker)
        .setRotation(ship.rotation);
      exhaust.setPosition(tailX, tailY);
      return { x: tailX, y: tailY };
    },
  };
}

/**
 * The player's lit, code-built ship idling in open space: it bobs and sways through its rendered bank
 * frames, a key light orbits it, and its twin engines burn with a flickering plume and exhaust.
 * Static under reduced motion.
 */
export function createMenuHero(scene: Phaser.Scene, hero: HeroPlan | null): MenuHero | null {
  const hull = getShipHull(getSelectedShipHull());
  if (!hero || !scene.textures.exists(hull.textureKey)) return null;
  generateEffectsParticleTextures(scene);

  const engines = createHeroEngines(scene, hero, hull);
  // A portrait that failed to load leaves the play sprite, which is always there.
  const portrait = scene.textures.exists(portraitKey(hull.id));
  const scale = portrait ? (hero.scale * PLAYER_SPRITE.width) / PORTRAIT_WIDTH : hero.scale;
  const ship = scene.add
    .image(
      hero.x,
      hero.y,
      portrait ? portraitKey(hull.id) : hull.textureKey,
      portrait ? undefined : String(bankToFrame(0, PLAYER_SPRITE.frames))
    )
    .setScale(scale)
    .setTint(hullTint(hull.id))
    .setDepth(11);
  const lights = lightHero(scene, ship, hero.shipHeight, hull.engineTint);
  const reducedMotion = prefersReducedMotion();
  let elapsed = 0;

  const pose = (): void => {
    const bob = Math.sin((elapsed / BOB_PERIOD_MS) * Math.PI * 2) * hero.shipHeight * 0.05;
    const bank = Math.sin((elapsed / SWAY_PERIOD_MS) * Math.PI * 2) * 0.75;
    ship.setPosition(hero.x + bank * hero.shipHeight * 0.12, hero.y + bob).setRotation(0.73 + bank * 0.06);
    if (portrait)
      ship.setScale(scale * Math.cos(bank * 0.5), scale); // The far wing foreshortens as the hull rolls.
    else {
      const frame = String(bankToFrame(bank, PLAYER_SPRITE.frames));
      if (ship.frame.name !== frame) ship.setFrame(frame);
    }
    const flicker = 0.85 + 0.15 * Math.sin(elapsed / 37) * Math.sin(elapsed / 23);
    const tail = engines.pose(ship, flicker);
    if (lights) {
      const orbit = (elapsed / ORBIT_PERIOD_MS) * Math.PI * 2;
      lights.key.setPosition(ship.x + Math.cos(orbit) * hero.shipHeight * 1.1, ship.y - hero.shipHeight * 0.4);
      lights.engine.setPosition(tail.x, tail.y).setIntensity(1.2 * flicker);
    }
  };
  pose();
  if (reducedMotion) engines.exhaust.stop();

  return {
    update(delta) {
      if (reducedMotion || !Number.isFinite(delta)) return;
      elapsed += delta;
      pose();
    },
    destroy() {
      for (const object of [ship, ...engines.objects]) object.destroy();
      if (lights) {
        scene.lights.removeLight(lights.key);
        scene.lights.removeLight(lights.engine);
      }
    },
  };
}
