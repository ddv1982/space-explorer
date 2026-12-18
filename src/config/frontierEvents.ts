import type { Echo } from './atlas';
import type { Line } from './story/chapters';
import type { Surface } from './surfaces';

export type SkyEvent = 'arrival' | 'signal' | 'shower' | 'flock' | 'lights' | 'eclipse' | 'front' | 'wreck';
export const scenes: Record<Echo, SkyEvent> = {
  farWake: 'arrival',
  farBerth: 'signal',
  farDebris: 'shower',
  farPod: 'flock',
  farFreight: 'arrival',
  farAce: 'arrival',
  farWing: 'arrival',
  farTower: 'lights',
  farShelter: 'lights',
  farSilence: 'signal',
  farEnd: 'lights',
};
export const local: Record<Surface['event'], SkyEvent> = {
  shoal: 'lights',
  leviathan: 'flock',
  embers: 'shower',
  clock: 'arrival',
  nursery: 'flock',
  beacon: 'front',
  choir: 'lights',
  windows: 'eclipse',
  sails: 'arrival',
  gravity: 'wreck',
  garden: 'front',
  suns: 'eclipse',
  migration: 'flock',
  dawn: 'lights',
};
export const chatter: Partial<Record<SkyEvent, Line>> = {
  eclipse: 'farEclipse',
  shower: 'farShower',
  front: 'farStorm',
  wreck: 'farSalvage',
};
export const roaming: SkyEvent[] = ['flock', 'arrival', 'front', 'shower', 'wreck', 'lights', 'eclipse'];
