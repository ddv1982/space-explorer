import * as THREE from 'three';
import type { FilmCue } from '../systems/audio/FilmSound';
import { createDirector, pilotFlyer, soundtrack, type Film, type FilmOptions } from './cast';
import { createSky, reflections } from './sky';
import { createStage, smooth } from './stage';

export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** The crossing shows ships from behind and a little above. The shipyard bakes that view at this angle. */
export const CHASE = Math.PI / 2 - 1.11;

type Triple = readonly [number, number, number];
interface Look {
  sun: THREE.Vector3;
  /** Nebula haze, its brighter veins and the disc of the sun. */
  dust: Triple;
  vein: Triple;
  disc: Triple;
  /** What polished panels reflect. */
  warm: Triple;
  limb: Triple;
  below: Triple;
  key: string;
  /** Fill from above and below. */
  fill: readonly [string, string];
  /** Keep clear of a title card. */
  titled?: boolean;
}

/** Sky, sun, fill and the pilot's own ship: what every film stands on. */
export function createSet(canvas: HTMLCanvasElement, options: FilmOptions, look: Look) {
  const stage = createStage(canvas);
  stage.resize(canvas.clientWidth || 1280, canvas.clientHeight || 720, devicePixelRatio);
  const { camera, near, far, renderer, flash, lens } = stage;
  const { sun } = look;
  const sky = createSky(renderer, camera, sun);
  sky.uniforms.dust.value.set(...look.dust);
  sky.uniforms.vein.value.set(...look.vein);
  sky.uniforms.sunColour.value.set(...look.disc);
  far.add(sky.mesh);
  const mirror = reflections(renderer, sun, {
    warm: new THREE.Color(...look.warm),
    limb: new THREE.Color(...look.limb),
    below: new THREE.Color(...look.below),
  });
  near.environment = far.environment = mirror.texture;

  const key = new THREE.DirectionalLight(look.key, 4);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -1.9, right: 1.9, top: 1.9, bottom: -1.9, near: 1, far: 30 });
  key.shadow.normalBias = 0.006;
  key.shadow.bias = -0.0006;
  key.shadow.radius = 5;
  key.position.copy(sun).multiplyScalar(14);
  const bounce = new THREE.HemisphereLight(...look.fill, 0.8);
  const lamp = new THREE.PointLight('#ffffff', 0, 0, 1.2);
  near.add(key, key.target, bounce, lamp);
  const day = new THREE.DirectionalLight(look.key, 3);
  day.position.copy(sun);
  const shine = new THREE.HemisphereLight(...look.fill, 0.8);
  far.add(day, shine);

  const pilot = pilotFlyer(options);
  near.add(pilot.ship);
  const director = createDirector(stage, look.titled);

  /** Every shot starts from the same light. */
  function reset(clock: number) {
    pilot.ship.visible = true;
    pilot.ship.position.set(0, 0, 0);
    pilot.ship.rotation.set(0, 0, 0);
    pilot.thrust(0.55, clock);
    pilot.power(1);
    flash.setRGB(0, 0, 0);
    lens.set(0.5, 0.5, 0, 0);
    lamp.intensity = 0;
    key.intensity = 4;
    bounce.intensity = 0.8;
    near.environmentIntensity = 0.95;
    far.environmentIntensity = 0.5;
    day.intensity = 3;
    shine.intensity = 0.8;
    sky.uniforms.stars.value = 1;
  }

  return {
    stage,
    camera,
    near,
    far,
    sky,
    key,
    bounce,
    lamp,
    day,
    shine,
    pilot,
    director,
    get wide() {
      return stage.width / stage.height > 1;
    },
    /** Cut the shots together, with a short dip to black between them. */
    async film(
      lines: number,
      cues: readonly FilmCue[],
      shot: (cut: number, u: number, clock: number) => void,
      /** False runs a shot straight on from the one before. */
      cuts: (cut: number) => boolean = () => true,
      weather?: { draw(target: THREE.WebGLRenderTarget, clock: number): void; dispose(): void }
    ): Promise<Film> {
      const film: Film = {
        cues: soundtrack(options, cues),
        resize: stage.resize,
        frame(time, clock, dt) {
          stage.pace(dt);
          const t = options.still ? (time >= lines - 0.2 ? lines : Math.floor(time) + 0.62) : Math.min(lines, time);
          if (options.still) clock = 2.4 + Math.floor(time);
          const cut = Math.min(lines - 1, Math.floor(t));
          const u = t - cut;
          reset(clock);
          shot(cut, u, clock);
          // The host dissolves into the first shot.
          const open = cut && cuts(cut) ? smooth(0, 0.045, u) : 1;
          const close = cut < lines - 1 && cuts(cut + 1) ? 1 - smooth(0.965, 1, u) : 1;
          stage.develop.fade.value = options.still ? 1 : open * close;
          director.aim();
          sky.update(stage.height);
          stage.render(clock, weather && ((target) => weather.draw(target, clock)));
        },
        dispose() {
          weather?.dispose();
          sky.dispose();
          mirror.dispose();
          stage.dispose();
        },
      };
      await Promise.all([renderer.compileAsync(near, camera), renderer.compileAsync(far, camera)]);
      // Draw every shot once behind the loading card, so no cut waits for a texture or a shader.
      for (let cut = 0; cut < lines; cut++) film.frame(cut + 0.5, 0, 0);
      return film;
    },
  };
}
