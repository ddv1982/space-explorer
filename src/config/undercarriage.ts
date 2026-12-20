import type { ShipHullId } from './shipHulls';

// Mounts in the side elevation are measured from the ship centre, nose left.
// The lip and clear opening are shared by both vehicles. Aft gear runs
// behind the near-side ramp so that long wings need not disappear.
interface Fitting {
  front: number;
  rear: number;
  belly: number;
  mass: number;
  trim: number;
  shell: number;
}
export const undercarriage: Record<ShipHullId, Fitting> = {
  vanguard: { front: -88, rear: 87, belly: 33, mass: 1, trim: 0xff781f, shell: 0xf5faff },
  falcon: { front: -80, rear: 85, belly: 30, mass: 0.78, trim: 0xee3038, shell: 0xffeee6 },
  bastion: { front: -93, rear: 98, belly: 54, mass: 1.32, trim: 0xff9624, shell: 0xb8cdef },
  spectre: { front: -69, rear: 83, belly: 36, mass: 0.81, trim: 0xc881ff, shell: 0x735596 },
  kestrel: { front: -85, rear: 90, belly: 30, mass: 0.84, trim: 0xfbc140, shell: 0xdafff3 },
  tempest: { front: -81, rear: 88, belly: 40, mass: 0.96, trim: 0x63eaff, shell: 0x84baff },
  leviathan: { front: -100, rear: 102, belly: 52, mass: 1.43, trim: 0x7dffae, shell: 0xb7e6cc },
  eclipse: { front: -77, rear: 89, belly: 42, mass: 1.14, trim: 0xffcf61, shell: 0x997044 },
  oriole: { front: -79, rear: 91, belly: 42, mass: 0.92, trim: 0xffbd51, shell: 0xffdaca },
};

// Logical atlas cells. Standard art has three texels per unit and HD has six.
export const gearFrames = {
  ram: [0, 0, 110, 24],
  guard: [0, 26, 70, 30],
  hub: [72, 26, 30, 30],
  foot: [114, 0, 72, 22],
  shutter: [0, 60, 110, 80],
  cabin: [114, 60, 110, 80],
  cheek: [0, 142, 128, 88],
  sill: [0, 232, 174, 22],
  hinge: [132, 144, 82, 46],
} as const;
