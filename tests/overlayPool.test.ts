import type Phaser from 'phaser';
import { describe, expect, mock, test } from 'bun:test';
import { mockPhaserModule } from './helpers/phaserMock';

mockPhaserModule();
const { OverlayPool, createShipLabel } = await import('../src/systems/effects/ephemeralOverlayTweens');

function createMockOverlayScene() {
  const createdTexts: Array<{
    text: string;
    renderedText: string;
    renderedColor: string;
    redrawCount: number;
    x: number;
    y: number;
    width: number;
    alpha: number;
    visible: boolean;
    style: { color: string };
    setText: ReturnType<typeof mock>;
    setColor: ReturnType<typeof mock>;
    destroy: ReturnType<typeof mock>;
  }> = [];
  const tweensAdd = mock();

  const scene = {
    cameras: { main: { width: 800, height: 600 } },
    scale: {
      width: 800,
      height: 600,
      getViewPort: () => ({ x: 0, y: 0, width: 800, height: 600 }),
    },
    tweens: { add: tweensAdd },
    add: {
      text: (x: number, y: number, value: string, style: { color?: string }) => {
        const initialColor = style.color ?? '#ffffff';
        const entry = {
          text: value,
          renderedText: value,
          renderedColor: initialColor,
          redrawCount: 0,
          x,
          y,
          width: value.length * 10,
          alpha: 1,
          visible: true,
          style: { color: initialColor },
          setOrigin() {
            return this;
          },
          setDepth() {
            return this;
          },
          setPosition(nx: number, ny: number) {
            this.x = nx;
            this.y = ny;
            return this;
          },
          setAlpha(alpha: number) {
            this.alpha = alpha;
            return this;
          },
          setVisible(visible: boolean) {
            this.visible = visible;
            return this;
          },
          // Mirror Phaser.GameObjects.Text.setText: only redraws when the string changes.
          setText: mock((next: string) => {
            if (next !== entry.text) {
              entry.text = next;
              entry.width = next.length * 10;
              entry.renderedText = next;
              entry.renderedColor = entry.style.color;
              entry.redrawCount += 1;
            }
            return entry;
          }),
          // Mirror Phaser.GameObjects.Text.setColor -> TextStyle.setColor -> updateText().
          setColor: mock((nextColor: string) => {
            entry.style.color = nextColor;
            entry.renderedColor = nextColor;
            entry.redrawCount += 1;
            return entry;
          }),
          destroy: mock(),
        };
        createdTexts.push(entry);
        return entry;
      },
    },
  } as unknown as Phaser.Scene;

  return { scene, createdTexts, tweensAdd };
}

describe('OverlayPool ship labels', () => {
  test('reuses pooled Text objects without tweens and redraws only when needed', () => {
    const { scene, createdTexts, tweensAdd } = createMockOverlayScene();
    const pool = new OverlayPool(scene);

    createShipLabel(scene, 200, 300, 'SHIELD +1', '#8afada', 900);
    expect(createdTexts).toHaveLength(1);
    expect(tweensAdd).not.toHaveBeenCalled();
    expect(createdTexts[0]!.visible).toBe(true);
    expect(createdTexts[0]!.redrawCount).toBe(0);

    // Advance past duration: label hides and returns to the pool.
    pool.update(950);
    expect(createdTexts[0]!.visible).toBe(false);

    // Re-emitting the same callout reuses the slot without any redraw.
    createShipLabel(scene, 420, 260, 'SHIELD +1', '#8afada', 900);
    expect(createdTexts).toHaveLength(1);
    expect(createdTexts[0]!.visible).toBe(true);
    expect(createdTexts[0]!.redrawCount).toBe(0);
    expect(createdTexts[0]!.setText).not.toHaveBeenCalled();
    expect(createdTexts[0]!.setColor).not.toHaveBeenCalled();

    // Re-emitting the same text with a different colour uses setColor() so Phaser redraws.
    pool.update(950);
    createShipLabel(scene, 420, 260, 'SHIELD +1', '#ff9b85', 900);
    expect(createdTexts).toHaveLength(1);
    expect(createdTexts[0]!.renderedText).toBe('SHIELD +1');
    expect(createdTexts[0]!.renderedColor).toBe('#ff9b85');
    expect(createdTexts[0]!.redrawCount).toBe(1);
    expect(createdTexts[0]!.setColor).toHaveBeenCalledTimes(1);
    expect(createdTexts[0]!.setText).not.toHaveBeenCalled();

    // Emitting a different label and colour updates style.color before setText so it redraws once.
    pool.update(950);
    createShipLabel(scene, 420, 260, 'RAPID FIRE', '#ffd887', 900);
    expect(createdTexts).toHaveLength(1);
    expect(createdTexts[0]!.renderedText).toBe('RAPID FIRE');
    expect(createdTexts[0]!.renderedColor).toBe('#ffd887');
    expect(createdTexts[0]!.redrawCount).toBe(2);
    expect(createdTexts[0]!.setText).toHaveBeenCalledTimes(1);
    expect(createdTexts[0]!.setText).toHaveBeenCalledWith('RAPID FIRE');
    expect(createdTexts[0]!.setColor).toHaveBeenCalledTimes(1);

    pool.destroy();
    expect(createdTexts[0]!.destroy).toHaveBeenCalledTimes(1);
  });

  test('simultaneous Magnet pickups get separate fixed lines clear of the ship', () => {
    const { scene, createdTexts } = createMockOverlayScene();
    const pool = new OverlayPool(scene);
    for (const y of [180, 400]) {
      createShipLabel(scene, 200, y, 'HULL REPAIRED', '#5dffa0');
      createShipLabel(scene, 200, y, '+1 SHIELD', '#9cd6ff');
      const [first, second] = createdTexts;
      expect(Math.abs(first.y - second.y)).toBeGreaterThanOrEqual(20);
      expect(Math.abs(second.y - y)).toBeGreaterThanOrEqual(30);
      const positions = [first.y, second.y];
      pool.update(500);
      expect([first.y, second.y]).toEqual(positions);
      pool.update(500);
    }
    pool.destroy();
  });

  test('caps the label pool at 12 active texts by recycling the oldest entry', () => {
    const { scene, createdTexts } = createMockOverlayScene();
    const pool = new OverlayPool(scene);

    for (let i = 0; i < 15; i += 1) {
      createShipLabel(scene, 200, 300, `CALLOUT ${i}`, '#ffffff', 900);
      pool.update(10);
    }

    expect(createdTexts).toHaveLength(12);
    expect(createdTexts[0]!.text).toBe('CALLOUT 12');

    pool.destroy();
  });
});
