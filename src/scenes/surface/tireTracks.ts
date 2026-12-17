import { longitude, offsetTo } from '@/systems/exploration/survey';
import type Phaser from 'phaser';
import type { Rover } from '@/systems/exploration/rover';

const spacing = 8;
const halfTread = 3;
const sectionWidth = 512;

function tread(ink: Phaser.GameObjects.Graphics, rover: Rover, x: number, origin: number) {
  const a = x - halfTread,
    b = x + halfTread;
  ink.lineBetween(a - origin, 3 - rover.surface(a), b - origin, 3 - rover.surface(b));
}

// Omega's echo has the same tread and terrain contact as the real tyres.
// A turn or a new tread cell changes the stroke. Camera motion only moves it.
export function futureTrack(scene: Phaser.Scene, rover: Rover) {
  const ink = scene.add.graphics().setBlendMode(1);
  let last = NaN,
    direction = 0;
  return {
    ink,
    draw(left: number, base: number, z: number, deploy: number) {
      const origin = Math.round(rover.x / spacing) * spacing;
      if (last !== origin || direction !== rover.direction) {
        last = origin;
        direction = rover.direction;
        ink.clear();
        for (let i = 0; i < 24; i++) {
          ink.lineStyle(2, rover.world.colour, (1 - i / 24) * 0.55);
          tread(ink, rover, origin + (i + 8) * spacing * direction, origin);
        }
      }
      ink
        .setPosition((origin - left) * z, base)
        .setScale(z)
        .setAlpha(deploy);
    },
  };
}

// One stroke per visited patch of ground. Revisiting a section never adds
// duplicate ink, and only sections intersecting the camera need rendering.
export function tireTracks(scene: Phaser.Scene, rover: Rover) {
  const sections = new Map<number, { ink: Phaser.GameObjects.Graphics; age: number }>();
  const printed = new Set<number>();
  let previous: number | undefined;

  function stamp(x: number) {
    x = longitude(x);

    const start = Math.floor(x / sectionWidth) * sectionWidth;
    let section = sections.get(start);
    if (!section) {
      const ink = scene.add.graphics().setDepth(3).lineStyle(2, 0x04101e, 0.8);
      section = { ink, age: 0 };
      sections.set(start, section);
    }
    section.age = 0;
    if (printed.has(x)) return;
    printed.add(x);
    tread(section.ink, rover, x, start);
  }

  return (
    left: number,
    base: number,
    zoom: number,
    grounded: boolean,
    visible: boolean,
    erosion: number,
    x = rover.x
  ) => {
    // Keep the tread pitch constant through boost and break the trail on jumps.
    const cell = visible && grounded ? Math.floor(x / spacing) : undefined;
    if (cell !== undefined && previous !== undefined && cell !== previous) {
      const end = previous + offsetTo(previous * spacing, cell * spacing) / spacing;
      if (Math.abs(end - previous) < 16)
        for (let i = Math.min(previous, end) + 1; i <= Math.max(previous, end); i++) stamp(i * spacing);
    }
    previous = cell;

    const width = scene.scale.width / zoom;
    for (const [start, section] of sections) {
      const offset = offsetTo(left, start);
      const { ink } = section;
      section.age = Math.min(1, section.age + erosion);
      ink.setVisible(visible && section.age < 1 && offset + sectionWidth > 0 && offset - halfTread < width);
      if (ink.visible)
        ink
          .setPosition(offset * zoom, base)
          .setScale(zoom)
          .setAlpha(1 - section.age);
      if (section.age === 1) {
        ink.destroy();
        sections.delete(start);
        for (let x = start; x < start + sectionWidth; x += spacing) printed.delete(x);
      }
    }
  };
}
