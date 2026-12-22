import { fittings } from './opposition.ts';
import {
  capital,
  hostile,
  sheet,
  PLAYER_SPRITE,
  BOSS_STYLES,
  bossTextureKey,
  ASTEROID_VARIANTS,
  MECHANISMS,
  type ShipyardSpriteSpec,
} from '../spriteSheet.ts';
export const sprites: readonly ShipyardSpriteSpec[] = [
  PLAYER_SPRITE,
  sheet('kestrel-ship', 'kestrel', 36, 44, 9, 38),
  sheet('bastion-ship', 'bastion', 36, 44, 9, 28),
  sheet('falcon-ship', 'falcon', 36, 44, 9, 40),
  sheet('spectre-ship', 'spectre', 36, 44, 9, 34),
  sheet('tempest-ship', 'tempest', 36, 44, 9, 32),
  sheet('leviathan-ship', 'leviathan', 36, 44, 9, 28),
  sheet('eclipse-ship', 'eclipse', 36, 44, 9, 37),
  sheet('oriole-ship', 'oriole', 36, 44, 9, 36),
  sheet('command', 'command', 88, 56, 3),
  sheet('fittings', 'fittings', 36, 44, 9),
  sheet('orbital', 'orbital', 92, 88, 3),
  sheet('frontier', 'frontier', 108, 88, 3),
  sheet('transit', 'transit', 96, 80, 5),
  sheet('mechanisms', 'mechanisms', 32, 32, MECHANISMS.length),
  { ...sheet('helper-ship', 'helper', 24, 30), edge: 0.8 },
  { ...sheet('korven', 'korven', 36, 44, 5, 35), edge: 1 },
  { ...sheet('magpie-texture', 'magpie', 32, 32, 5, 34), edge: 1 },
  { ...sheet('tether-texture', 'tether', 32, 30, 5, 34), edge: 1 },
  { ...sheet('sleeper-texture', 'sleeper', 32, 32, 5), edge: 1 },
  hostile('scout-texture', 'scout', 26, 28, 3, 26),
  hostile('fighter-texture', 'fighter', 36, 36, 5, 39),
  hostile('bomber-texture', 'bomber', 44, 38, 3),
  hostile('gunship-texture', 'gunship', 40, 40),
  hostile('swarm-texture', 'swarm', 20, 20, 3, 36),
  hostile('swarmling-texture', 'swarmling', 14, 14),
  hostile('diver-texture', 'diver', 24, 30, 3),
  hostile('dodger-texture', 'dodger', 30, 24, 5, 43),
  hostile('sower-texture', 'sower', 34, 34),
  hostile('lancer-texture', 'lancer', 22, 40, 3),
  hostile('splitter-texture', 'splitter', 30, 26),
  hostile('picket-turret', 'turret', 24, 24),
  hostile('sower-mine', 'mine', 16, 16),
  ...BOSS_STYLES.map((style) =>
    fittings[style].capital
      ? // Its own file name: a tab still open on an older release loads `boss-<style>`.
        capital(bossTextureKey(style), `capital-${style}`)
      : sheet(bossTextureKey(style), `boss-${style}`, 88, 56)
  ),
  { ...sheet('asteroid-texture', 'asteroid', 44, 44, ASTEROID_VARIANTS), edge: 0.8, makes: true },
];
