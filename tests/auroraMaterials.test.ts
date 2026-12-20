import { expect, test } from 'bun:test';
import { materialField } from '../scripts/renderMaterials';

for (const event of ['migration', 'beacon'] as const) {
  test(`${event} breaks up parallel bands without flattening the relief`, () => {
    const height = materialField(event);
    let across = 0,
      down = 0,
      sum = 0,
      squares = 0;
    // At the front bank a tile spans roughly eight times as many road
    // pixels horizontally as vertically. Compare equal projected steps.
    const columns = 192,
      rows = 24;
    for (let x = 0; x < columns; x++) {
      for (let y = 0; y < rows; y++) {
        const u = x / columns,
          v = y / rows,
          h = height(u, v);
        across += Math.abs(h - height(u + 0.25 / columns, v));
        down += Math.abs(h - height(u, v + 0.25 / rows));
        sum += h;
        squares += h * h;
      }
    }
    const samples = columns * rows;
    expect(Math.abs(sum / samples - 0.56)).toBeLessThan(0.04);
    expect(down / across).toBeLessThan(2);
    expect(Math.sqrt(squares / samples - (sum / samples) ** 2)).toBeGreaterThan(0.07);
  });
}
