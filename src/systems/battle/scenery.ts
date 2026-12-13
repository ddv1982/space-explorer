import type { TerrainKind } from '@/config/LevelsConfig';
import { PARTICLE, PARTICLE_ATLAS } from '../effects/particleTextureFactory';

// The gravity lens is already rendered by the orbital background.
export type Site = Exclude<TerrainKind, 'lens'> | 'leviathan';
type Scenery = [texture: string, frame: string, tint: number, radius: number, hp: number];

export const scenery: Record<Site, Scenery> = {
  aurora: ['aurora', '__BASE', 0x52ffcf, 92, 5],
  ice: ['transit', '3', 0x85eaff, 42, 5],
  vent: ['transit', '4', 0xff7846, 43, 5],
  rotor: ['mechanisms', '4', 0xffd995, 36, 5],
  prism: ['transit', '3', 0xfe88ff, 42, 5],
  wreck: ['frontier', '1', 0xffba7b, 48, 5],
  storm: ['storm', '__BASE', 0x88beff, 95, 5],
  shadow: [PARTICLE_ATLAS, PARTICLE.glow, 0x01031b, 98, 5],
  nest: ['frontier', '2', 0xff805f, 49, 10],
  ruin: ['frontier', '1', 0xffb051, 60, 10],
  mirror: ['transit', '3', 0x66dfff, 54, 10],
  calf: ['passage', '3', 0x61ffdc, 89, 20],
  sail: ['frontier', '0', 0xffca71, 57, 10],
  leviathan: ['passage', '3', 0x77ffe5, 80, 5],
};
