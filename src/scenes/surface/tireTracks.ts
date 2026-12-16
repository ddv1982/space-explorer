import type Phaser from 'phaser';
import type { Rover } from '@/systems/exploration/rover';
import { terrain } from '@/systems/exploration/terrain';

const spacing = 8;
const halfTread = 3;
const sectionWidth = 512;

// One stroke per visited patch of ground. Revisiting a section never adds
// duplicate ink, and only sections intersecting the camera need rendering.
export function tireTracks(scene: Phaser.Scene, rover: Rover) {
  const sections = new Map<number, Phaser.GameObjects.Graphics>();
  const printed = new Set<number>();
  let previous: number | undefined;

  function stamp(x: number) {
    if (printed.has(x)) return;
    printed.add(x);
    const start = Math.floor(x / sectionWidth) * sectionWidth;
    let ink = sections.get(start);
    if (!ink) {
      ink = scene.add.graphics().setDepth(3).lineStyle(2, 0x04101e, 0.8);
      sections.set(start, ink);
    }
    const a = x - halfTread;
    const b = x + halfTread;
    ink.lineBetween(a - start, 3 - terrain(rover.world, a), b - start, 3 - terrain(rover.world, b));
  }

  return (left: number, base: number, zoom: number, grounded: boolean, visible: boolean) => {
    // Keep the tread pitch constant through boost and break the trail on jumps.
    const cell = visible && grounded ? Math.floor(rover.x / spacing) : undefined;
    if (cell !== undefined && previous !== undefined && cell !== previous) {
      const last = Math.max(previous, cell);
      for (let i = Math.min(previous, cell) + 1; i <= last; i++) stamp(i * spacing);
    }
    previous = cell;

    const right = left + scene.scale.width / zoom;
    for (const [start, ink] of sections) {
      ink.setVisible(visible && start + sectionWidth > left && start - halfTread < right);
      if (ink.visible) ink.setPosition((start - left) * zoom, base).setScale(zoom);
    }
  };
}
