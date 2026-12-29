import * as THREE from 'three';
import type { ShipHullId } from '../config/shipHulls';
import { MODEL_BUILDERS } from '../shipyard';
import type { FilmCue } from '../systems/audio/FilmSound';
import { filmHull, flare, plume } from './hulls';
import { mix, type Stage } from './stage';

/** Film units per model unit. A pilot's ship is about two units long. */
export const UNIT = 0.05;

/** Where the first frame after the film draws the ship, in fractions of the view. */
interface Landing {
  x: number;
  y: number;
  /** CSS pixels per model unit. */
  scale: number;
}

export interface Film {
  /** Sounds that belong to the picture, in script order. */
  cues?: readonly FilmCue[];
  /** `t` counts spoken lines: 3.5 is halfway through the fourth. `clock` never stops. */
  frame(t: number, clock: number, dt: number): void;
  resize(width: number, height: number, dpr: number): void;
  dispose(): void;
}

export interface FilmOptions {
  hull: ShipHullId;
  /** Livery, as combat multiplies it over the sheet. */
  tint: number;
  engine: number;
  landing: () => Landing;
  /** Hold one composed frame per line instead of moving the camera. */
  still: boolean;
}

/** Reduced motion keeps the silences and swells, not sounds tied to an action between poses. */
export const soundtrack = ({ still }: FilmOptions, cues: readonly FilmCue[]) =>
  still ? cues.filter((cue) => 'hush' in cue || 'swell' in cue) : cues;

/** A slow hand-held drift, so a locked camera still breathes. */
export const sway = (clock: number, k: number) =>
  Math.sin(clock * 0.61 + k * 2.1) * 0.6 + Math.sin(clock * 0.23 + k * 5.3) * 0.8;

export function flyer(file: string, engine: THREE.ColorRepresentation, bay?: number) {
  const ship = filmHull(MODEL_BUILDERS[file](0), UNIT, bay);
  const jets = [-1, 1].map((side) => {
    const jet = plume(engine, 0.085, 1.5);
    jet.mesh.position.set(side * 3.12 * UNIT, 1.45 * UNIT, 17.5 * UNIT);
    ship.add(jet.mesh);
    return jet;
  });
  const wash = new THREE.PointLight(engine, 0, 2.4, 1.6);
  wash.position.set(0, 0.35, 1.25);
  ship.add(wash);
  const lamps = new Map<THREE.MeshStandardMaterial, number>();
  ship.traverse((part) => {
    if (part instanceof THREE.Mesh && part.material instanceof THREE.MeshStandardMaterial)
      lamps.set(part.material, part.material.emissiveIntensity);
  });
  return {
    ship,
    /** Every lamp and burner on the hull, from 1 for alive to 0 for dead. */
    power(level: number) {
      for (const [material, full] of lamps) material.emissiveIntensity = full * level;
    },
    thrust(power: number, clock: number) {
      for (const jet of jets) {
        jet.uniforms.thrust.value = power;
        jet.uniforms.clock.value = clock;
        jet.mesh.visible = power > 0.01;
      }
      wash.intensity = power * 0.55;
    },
  };
}

/** Paint every plate of a flyer in one livery. */
export function paint(ship: THREE.Object3D, tint: number) {
  const livery = new THREE.Color().setHex(tint, THREE.SRGBColorSpace);
  const painted = new Set<THREE.Material>();
  ship.traverse((part) => {
    if (!(part instanceof THREE.Mesh) || !(part.material instanceof THREE.MeshStandardMaterial)) return;
    if (!painted.has(part.material)) part.material.color.multiply(livery);
    painted.add(part.material);
  });
}

/** The player's own hull in its own livery. */
export function pilotFlyer({ hull, engine, tint }: FilmOptions) {
  const pilot = flyer(hull === 'vanguard' ? 'player' : hull, engine);
  paint(pilot.ship, tint);
  return pilot;
}

/** Elara's ship. Her bridge light is the only warm thing on it. */
export function elaraFlyer() {
  const kestrel = flyer('kestrel', '#3dffc4');
  const bridge = flare('#ffb45e');
  bridge.uniforms.size.value = 0.6;
  bridge.uniforms.streak.value = 0.25;
  bridge.mesh.position.set(0, 0.34, -0.36);
  kestrel.ship.add(bridge.mesh);
  let cabin = new THREE.MeshPhysicalMaterial();
  kestrel.ship.traverse((part) => {
    if (!(part instanceof THREE.Mesh)) return;
    const material = part.material;
    if (material instanceof THREE.MeshPhysicalMaterial && material.roughness < 0.1) cabin = material;
  });
  cabin.emissive.set('#ff9a3c');
  return { ...kestrel, cabin, bridge };
}

/**
 * Frames every shot, widens it for portrait and ends on the exact view the game takes over.
 * `titled` leaves room for a title card: on the left of a wide screen, or low on a tall one.
 */
export function createDirector(stage: Stage, titled = false) {
  const { camera } = stage;
  const target = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  let base = 40;
  let settled = 0;
  return {
    look(from: THREE.Vector3, at: THREE.Vector3, fov: number, clock: number, shake = 0.004) {
      const reach = from.distanceTo(at) * shake;
      camera.position.set(
        from.x + sway(clock, 1) * reach,
        from.y + sway(clock, 2) * reach,
        from.z + sway(clock, 3) * reach
      );
      base = fov;
      settled = 0;
      target.copy(at);
      up.set(0, 1, 0);
    },
    /**
     * Ease from the shot above into the game's own view of a ship at the origin: `pitch` is the camera's height
     * angle behind it. Call after `look`, once the ship stands still.
     */
    settle(amount: number, landing: Landing, pitch: number) {
      settled = amount;
      if (amount <= 0) return;
      const { x, y, scale } = landing;
      const fov = mix(base, 16, amount);
      const tall = stage.height * (UNIT / scale);
      const wide = stage.width * (UNIT / scale);
      const high = tall / 2 / Math.tan(THREE.MathUtils.degToRad(8));
      const angle = mix(Math.atan2(camera.position.y, camera.position.z), pitch, amount);
      const range = Math.exp(mix(Math.log(camera.position.length()), Math.log(high), amount));
      // Slide the ship to its mark in screen space, so it never leaves the frame.
      const seen =
        (range * Math.tan(THREE.MathUtils.degToRad(fov / 2))) / (high * Math.tan(THREE.MathUtils.degToRad(8)));
      up.set(0, Math.cos(angle), -Math.sin(angle)).normalize();
      const dx = (0.5 - x) * wide * amount * seen,
        rise = (y - 0.5) * tall * amount * seen;
      camera.position
        .set(camera.position.x * (1 - amount) + dx, Math.sin(angle) * range, Math.cos(angle) * range)
        .addScaledVector(up, rise);
      target.multiplyScalar(1 - amount).addScaledVector(up, rise);
      target.x += dx;
      base = fov;
    },
    /** Point the camera. The frame is widened for portrait and lifted clear of the captions. */
    aim() {
      const aspect = stage.width / stage.height;
      const room = mix(Math.min(2.2, Math.max(1, 1.28 / aspect)), 1, settled);
      camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(base / 2)) * room));
      camera.up.copy(up);
      camera.lookAt(target);
      const tall = aspect < 1;
      const lift = (titled ? (tall ? 0.16 : 0) : tall ? 0.07 : 0.045) * (1 - settled) * stage.height;
      const aside = titled && !tall ? -0.17 * stage.width : 0;
      camera.setViewOffset(stage.width, stage.height, aside, lift, stage.width, stage.height);
      camera.updateMatrixWorld();
    },
  };
}
